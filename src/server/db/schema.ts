import {
  boolean,
  doublePrecision,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  integer,
  uniqueIndex,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const pulangiMemberRole = pgEnum('pulangi_member_role', [
  'Admin',
  'ChapterAdmin',
  'Responder',
]);

export const announcementPriority = pgEnum('announcement_priority', [
  'Urgent',
  'General',
]);

export const incidentStatus = pgEnum('incident_status', [
  'Draft',
  'Monitoring',
  'Active',
  'Resolved',
]);

export const incidentSeverity = pgEnum('incident_severity', [
  'Low',
  'Moderate',
  'High',
  'Critical',
]);

export const pushDeliveryStatus = pgEnum('push_delivery_status', [
  'Pending',
  'Sent',
  'Failed',
]);

export const regions = pgTable(
  'regions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 12 }).notNull(),
    name: text('name').notNull(),
    islandGroup: varchar('island_group', { length: 16 }).notNull(),
    active: boolean('active').notNull().default(true),
  },
  (table) => [unique('regions_code_unique').on(table.code)],
);

export const chapters = pgTable(
  'chapters',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    regionId: uuid('region_id')
      .notNull()
      .references(() => regions.id, { onDelete: 'restrict' }),
    code: varchar('code', { length: 32 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    coordinatorCallsign: varchar('coordinator_callsign', { length: 10 }),
    contactUrl: text('contact_url'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('chapters_region_code_unique').on(table.regionId, table.code),
    index('chapters_region_active_idx').on(table.regionId, table.active),
  ],
);

export const pulangiAccounts = pgTable(
  'pulangi_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    callsign: varchar('callsign', { length: 10 }).notNull(),
    passwordSalt: varchar('password_salt', { length: 22 }).notNull(),
    passwordHash: varchar('password_hash', { length: 86 }).notNull(),
    requestedChapterId: uuid('requested_chapter_id').references(
      () => chapters.id,
      { onDelete: 'set null' },
    ),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('pulangi_accounts_callsign_unique').on(table.callsign),
    index('pulangi_accounts_requested_chapter_idx').on(
      table.requestedChapterId,
    ),
  ],
);

export const pulangiSessions = pgTable(
  'pulangi_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => pulangiAccounts.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('pulangi_sessions_account_idx').on(table.accountId),
    index('pulangi_sessions_expires_at_idx').on(table.expiresAt),
  ],
);

export const pulangiAuthAttempts = pgTable('pulangi_auth_attempts', {
  callsign: varchar('callsign', { length: 10 })
    .primaryKey()
    .references(() => pulangiAccounts.callsign, { onDelete: 'cascade' }),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  windowStartedAt: timestamp('window_started_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
});

export const pulangiMembers = pgTable(
  'pulangi_members',
  {
    authUserId: text('auth_user_id').primaryKey(),
    memberId: varchar('member_id', { length: 32 }).notNull().unique(),
    callsign: varchar('callsign', { length: 32 }).notNull(),
    role: pulangiMemberRole('role').notNull().default('Responder'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
);

export const memberChapters = pgTable(
  'member_chapters',
  {
    memberUserId: text('member_user_id')
      .notNull()
      .references(() => pulangiMembers.authUserId, { onDelete: 'cascade' }),
    chapterId: uuid('chapter_id')
      .notNull()
      .references(() => chapters.id, { onDelete: 'restrict' }),
    isPrimary: boolean('is_primary').notNull().default(false),
    joinedAt: timestamp('joined_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'member_chapters_pkey',
      columns: [table.memberUserId, table.chapterId],
    }),
    index('member_chapters_chapter_idx').on(table.chapterId),
    uniqueIndex('member_chapters_one_primary_per_member_idx')
      .on(table.memberUserId)
      .where(sql`${table.isPrimary} = true`),
  ],
);

export const chapterAdmins = pgTable(
  'chapter_admins',
  {
    memberUserId: text('member_user_id')
      .notNull()
      .references(() => pulangiMembers.authUserId, { onDelete: 'cascade' }),
    chapterId: uuid('chapter_id')
      .notNull()
      .references(() => chapters.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'chapter_admins_pkey',
      columns: [table.memberUserId, table.chapterId],
    }),
    index('chapter_admins_chapter_idx').on(table.chapterId),
  ],
);

export const announcements = pgTable(
  'announcements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: varchar('title', { length: 120 }).notNull(),
    body: text('body').notNull(),
    priority: announcementPriority('priority').notNull().default('General'),
    authorUserId: text('author_user_id').notNull(),
    authorCallsign: varchar('author_callsign', { length: 32 }).notNull(),
    authorRole: pulangiMemberRole('author_role').notNull(),
    chapterId: uuid('chapter_id').references(() => chapters.id, {
      onDelete: 'restrict',
    }),
    pinned: boolean('pinned').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('announcements_created_at_idx').on(table.createdAt),
    index('announcements_chapter_created_at_idx').on(
      table.chapterId,
      table.createdAt,
    ),
  ],
);

export const announcementReads = pgTable(
  'announcement_reads',
  {
    announcementId: uuid('announcement_id')
      .notNull()
      .references(() => announcements.id, { onDelete: 'cascade' }),
    memberUserId: text('member_user_id')
      .notNull()
      .references(() => pulangiMembers.authUserId, { onDelete: 'cascade' }),
    readAt: timestamp('read_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'announcement_reads_pkey',
      columns: [table.announcementId, table.memberUserId],
    }),
    index('announcement_reads_member_idx').on(table.memberUserId),
  ],
);

export const incidents = pgTable(
  'incident_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    chapterId: uuid('chapter_id').references(() => chapters.id, {
      onDelete: 'restrict',
    }),
    title: varchar('title', { length: 120 }).notNull(),
    status: incidentStatus('status').notNull().default('Draft'),
    severity: incidentSeverity('severity').notNull(),
    summary: text('summary').notNull(),
    locationText: varchar('location_text', { length: 255 }).notNull(),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    reportedBy: text('reported_by')
      .notNull()
      .references(() => pulangiMembers.authUserId, { onDelete: 'restrict' }),
    verifiedBy: text('verified_by').references(
      () => pulangiMembers.authUserId,
      { onDelete: 'set null' },
    ),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('incident_reports_status_published_idx').on(
      table.status,
      table.publishedAt,
    ),
    index('incident_reports_chapter_idx').on(table.chapterId),
  ],
);

export const incidentAcknowledgements = pgTable(
  'incident_acknowledgements',
  {
    incidentId: uuid('incident_id')
      .notNull()
      .references(() => incidents.id, { onDelete: 'cascade' }),
    memberUserId: text('member_user_id')
      .notNull()
      .references(() => pulangiMembers.authUserId, { onDelete: 'cascade' }),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'incident_acknowledgements_pkey',
      columns: [table.incidentId, table.memberUserId],
    }),
    index('incident_acknowledgements_member_idx').on(table.memberUserId),
  ],
);

export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    memberUserId: text('member_user_id')
      .notNull()
      .references(() => pulangiMembers.authUserId, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    expirationTime: timestamp('expiration_time', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('push_subscriptions_endpoint_unique').on(table.endpoint),
    index('push_subscriptions_member_idx').on(table.memberUserId),
  ],
);

export const pushDeliveries = pgTable(
  'push_deliveries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    announcementId: uuid('announcement_id')
      .notNull()
      .references(() => announcements.id, { onDelete: 'cascade' }),
    subscriptionId: uuid('subscription_id')
      .notNull()
      .references(() => pushSubscriptions.id, { onDelete: 'cascade' }),
    status: pushDeliveryStatus('status').notNull().default('Pending'),
    attempts: integer('attempts').notNull().default(0),
    lastErrorCode: integer('last_error_code'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('push_deliveries_announcement_subscription_unique').on(
      table.announcementId,
      table.subscriptionId,
    ),
    index('push_deliveries_status_created_idx').on(
      table.status,
      table.createdAt,
    ),
  ],
);
