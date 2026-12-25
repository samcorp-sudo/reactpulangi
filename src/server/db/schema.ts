import {
  boolean,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  integer,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const pulangiMemberRole = pgEnum('pulangi_member_role', [
  'Admin',
  'Responder',
]);

export const announcementPriority = pgEnum('announcement_priority', [
  'Urgent',
  'General',
]);

export const pulangiAccounts = pgTable(
  'pulangi_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    callsign: varchar('callsign', { length: 10 }).notNull(),
    passwordSalt: varchar('password_salt', { length: 22 }).notNull(),
    passwordHash: varchar('password_hash', { length: 86 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('pulangi_accounts_callsign_unique').on(table.callsign),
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
    pinned: boolean('pinned').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('announcements_created_at_idx').on(table.createdAt)],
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
