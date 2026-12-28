import { attachDatabasePool } from '@neon/functions';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  sql,
} from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Hono, type MiddlewareHandler } from 'hono';
import { cors } from 'hono/cors';
import { zValidator } from '@hono/zod-validator';
import { Pool } from 'pg';
import { z } from 'zod';
import { isValidCallsign, normalizeCallsign } from '../callsign';
import {
  createSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from './auth-crypto';
import {
  announcementReads,
  announcements,
  chapters,
  chapterAdmins,
  incidentAcknowledgements,
  incidents,
  memberChapters,
  pulangiAccounts,
  pulangiAuthAttempts,
  pulangiMembers,
  pulangiSessions,
  pushDeliveries,
  pushSubscriptions,
  regions,
} from './db/schema';
import {
  getPushErrorStatus,
  isAllowedPushEndpoint,
  isPushConfigured,
  sendPushNotification,
  vapidPublicKey,
} from './push';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');

const allowedOrigins = (
  process.env.PULANGI_ALLOWED_ORIGINS ??
  'http://localhost:5174,http://127.0.0.1:5174'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const pool = new Pool({ connectionString: databaseUrl, max: 5 });
attachDatabasePool(pool);
const db = drizzle(pool);

type Member = {
  id: string;
  authUserId: string;
  callsign: string;
  role: 'Admin' | 'ChapterAdmin' | 'Responder';
};

type ApiEnvironment = {
  Variables: {
    member: Member;
    session: {
      accountId: string;
      tokenHash: string;
    };
  };
};

const app = new Hono<ApiEnvironment>();

app.use(
  '/api/*',
  async (c, next) => {
    const origin = c.req.header('Origin');
    if (origin && !allowedOrigins.includes(origin)) {
      return c.json({ error: 'Origin is not allowed.' }, 403);
    }
    await next();
  },
  cors({
    origin: allowedOrigins,
    allowHeaders: ['Authorization', 'Content-Type'],
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    maxAge: 86400,
  }),
);

app.get('/api/health', async (c) => {
  await db.execute(sql`select 1`);
  return c.json({ status: 'ok' });
});

app.get('/api/regions', async (c) => {
  const rows = await db
    .select({
      id: regions.id,
      code: regions.code,
      name: regions.name,
      islandGroup: regions.islandGroup,
      chapterCount: sql<number>`count(${chapters.id})::int`,
    })
    .from(regions)
    .leftJoin(
      chapters,
      and(eq(chapters.regionId, regions.id), eq(chapters.active, true)),
    )
    .where(eq(regions.active, true))
    .groupBy(regions.id, regions.code, regions.name, regions.islandGroup)
    .orderBy(asc(regions.code));

  return c.json({ regions: rows });
});

const chapterQuery = z
  .object({
    region: z
      .string()
      .trim()
      .max(12)
      .regex(/^[A-Z0-9-]+$/)
      .optional(),
  })
  .strict();

app.get('/api/chapters', zValidator('query', chapterQuery), async (c) => {
  const { region } = c.req.valid('query');
  const rows = await db
    .select({
      id: chapters.id,
      code: chapters.code,
      name: chapters.name,
      description: chapters.description,
      coordinatorCallsign: chapters.coordinatorCallsign,
      contactUrl: chapters.contactUrl,
      regionId: regions.id,
      regionCode: regions.code,
      regionName: regions.name,
    })
    .from(chapters)
    .innerJoin(regions, eq(regions.id, chapters.regionId))
    .where(
      and(
        eq(chapters.active, true),
        eq(regions.active, true),
        region ? eq(regions.code, region) : undefined,
      ),
    )
    .orderBy(asc(regions.code), asc(chapters.name));

  return c.json({ chapters: rows });
});

const callsignInput = z
  .string()
  .trim()
  .refine(isValidCallsign);
const signupInput = z
  .object({
    callsign: callsignInput,
    password: z.string().min(8).max(128),
    chapterId: z.string().uuid(),
  })
  .strict();
const loginInput = z
  .object({
    callsign: callsignInput,
    password: z.string().min(1).max(128),
  })
  .strict();

function isCallsignConflict(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505' &&
    'constraint' in error &&
    error.constraint === 'pulangi_accounts_callsign_unique'
  );
}

function isMemberIdConflict(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505' &&
    'constraint' in error &&
    error.constraint === 'pulangi_members_member_id_unique'
  );
}

app.post(
  '/api/auth/signup',
  zValidator('json', signupInput, (result, c) => {
    if (!result.success) {
      return c.json(
        {
          error:
            'Choose a chapter, use a 2–10 character callsign, and enter a password of at least 8 characters.',
        },
        400,
      );
    }
  }),
  async (c) => {
    const {
      callsign: rawCallsign,
      password,
      chapterId,
    } = c.req.valid('json');
    const callsign = normalizeCallsign(rawCallsign);
    const [chapter] = await db
      .select({ id: chapters.id })
      .from(chapters)
      .innerJoin(regions, eq(regions.id, chapters.regionId))
      .where(
        and(
          eq(chapters.id, chapterId),
          eq(chapters.active, true),
          eq(regions.active, true),
        ),
      )
      .limit(1);

    if (!chapter) {
      return c.json({ error: 'Choose an active chapter.' }, 422);
    }

    const credentials = await hashPassword(password);

    try {
      await db.insert(pulangiAccounts).values({
        callsign,
        passwordSalt: credentials.salt,
        passwordHash: credentials.hash,
        requestedChapterId: chapter.id,
      });
    } catch (error) {
      if (isCallsignConflict(error)) {
        return c.json({ error: 'That callsign is already registered.' }, 409);
      }
      throw error;
    }

    return c.json(
      {
        message:
          'Account created. The selected chapter admin must approve your member access before you can sign in.',
      },
      201,
    );
  },
);

const MAX_FAILED_LOGINS = 5;

app.post(
  '/api/auth/login',
  zValidator('json', loginInput, (result, c) => {
    if (!result.success) {
      return c.json({ error: 'Enter a valid callsign and password.' }, 400);
    }
  }),
  async (c) => {
    const { callsign: rawCallsign, password } = c.req.valid('json');
    const callsign = normalizeCallsign(rawCallsign);
    const [attempt] = await db
      .select({
        failedAttempts: pulangiAuthAttempts.failedAttempts,
        windowStartedAt: pulangiAuthAttempts.windowStartedAt,
        lockedUntil: pulangiAuthAttempts.lockedUntil,
      })
      .from(pulangiAuthAttempts)
      .where(eq(pulangiAuthAttempts.callsign, callsign))
      .limit(1);

    if (attempt?.lockedUntil && attempt.lockedUntil.getTime() > Date.now()) {
      return c.json(
        { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
        429,
      );
    }

    const [account] = await db
      .select({
        id: pulangiAccounts.id,
        callsign: pulangiAccounts.callsign,
        passwordSalt: pulangiAccounts.passwordSalt,
        passwordHash: pulangiAccounts.passwordHash,
      })
      .from(pulangiAccounts)
      .where(eq(pulangiAccounts.callsign, callsign))
      .limit(1);

    const dummySalt = Buffer.alloc(16).toString('base64url');
    const dummyHash = Buffer.alloc(64).toString('base64url');
    const passwordMatches = await verifyPassword(
      password,
      account?.passwordSalt ?? dummySalt,
      account?.passwordHash ?? dummyHash,
    );

    if (!account || !passwordMatches) {
      if (account) {
        await db.execute(sql`
          INSERT INTO pulangi_auth_attempts
            (callsign, failed_attempts, window_started_at, locked_until)
          VALUES (${callsign}, 1, NOW(), NULL)
          ON CONFLICT (callsign) DO UPDATE SET
            failed_attempts = CASE
              WHEN pulangi_auth_attempts.window_started_at
                < NOW() - INTERVAL '15 minutes'
              THEN 1
              ELSE pulangi_auth_attempts.failed_attempts + 1
            END,
            window_started_at = CASE
              WHEN pulangi_auth_attempts.window_started_at
                < NOW() - INTERVAL '15 minutes'
              THEN NOW()
              ELSE pulangi_auth_attempts.window_started_at
            END,
            locked_until = CASE
              WHEN CASE
                WHEN pulangi_auth_attempts.window_started_at
                  < NOW() - INTERVAL '15 minutes'
                THEN 1
                ELSE pulangi_auth_attempts.failed_attempts + 1
              END >= ${MAX_FAILED_LOGINS}
              THEN NOW() + INTERVAL '15 minutes'
              ELSE NULL
            END
        `);
      }
      return c.json({ error: 'Callsign or password was not accepted.' }, 401);
    }

    await db
      .delete(pulangiAuthAttempts)
      .where(eq(pulangiAuthAttempts.callsign, callsign));

    const [member] = await db
      .select({ id: pulangiMembers.memberId })
      .from(pulangiMembers)
      .where(
        and(
          eq(pulangiMembers.authUserId, account.id),
          eq(pulangiMembers.active, true),
        ),
      )
      .limit(1);

    if (!member) {
      return c.json(
        {
          error:
            'Your account is awaiting activation by a REACT Philippines administrator.',
        },
        403,
      );
    }

    const token = createSessionToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await db.insert(pulangiSessions).values({
      accountId: account.id,
      tokenHash: hashSessionToken(token),
      expiresAt,
    });

    return c.json({ token, expiresAt: expiresAt.toISOString() });
  },
);

async function findSession(
  authorization: string | undefined,
): Promise<{ accountId: string; tokenHash: string } | null> {
  if (!authorization?.toLowerCase().startsWith('bearer ')) return null;
  const token = authorization.slice(7).trim();
  if (!token) return null;

  const tokenHash = hashSessionToken(token);
  const [session] = await db
    .select({ accountId: pulangiSessions.accountId })
    .from(pulangiSessions)
    .where(
      and(
        eq(pulangiSessions.tokenHash, tokenHash),
        gt(pulangiSessions.expiresAt, new Date()),
      ),
    )
    .limit(1);

  return session ? { accountId: session.accountId, tokenHash } : null;
}

const authenticateSession: MiddlewareHandler<ApiEnvironment> = async (
  c,
  next,
) => {
  const session = await findSession(c.req.header('Authorization'));
  if (!session) {
    return c.json({ error: 'Your session is invalid or has expired.' }, 401);
  }
  c.set('session', session);
  await next();
};

app.post('/api/auth/logout', authenticateSession, async (c) => {
  await db
    .delete(pulangiSessions)
    .where(eq(pulangiSessions.tokenHash, c.get('session').tokenHash));
  return c.json({ signedOut: true });
});

const authenticateMember: MiddlewareHandler<ApiEnvironment> = async (
  c,
  next,
) => {
  const session = await findSession(c.req.header('Authorization'));
  if (!session) {
    return c.json({ error: 'Your session is invalid or has expired.' }, 401);
  }
  c.set('session', session);

  const [member] = await db
    .select({
      id: pulangiMembers.memberId,
      authUserId: pulangiMembers.authUserId,
      callsign: pulangiMembers.callsign,
      role: pulangiMembers.role,
    })
    .from(pulangiMembers)
    .where(
      and(
        eq(pulangiMembers.authUserId, session.accountId),
        eq(pulangiMembers.active, true),
      ),
    )
    .limit(1);

  if (!member) {
    return c.json(
      { error: 'Your account does not yet have active REACT Philippines member access.' },
      403,
    );
  }

  c.set('member', member);
  await next();
};

const requireAdmin: MiddlewareHandler<ApiEnvironment> = async (c, next) => {
  if (c.get('member').role !== 'Admin') {
    return c.json({ error: 'Administrator access is required.' }, 403);
  }
  await next();
};

const requireChapterApprover: MiddlewareHandler<ApiEnvironment> = async (
  c,
  next,
) => {
  if (
    c.get('member').role !== 'Admin' &&
    c.get('member').role !== 'ChapterAdmin'
  ) {
    return c.json({ error: 'Chapter administrator access is required.' }, 403);
  }
  await next();
};

function activeChapterIdsForMember(memberUserId: string) {
  return db
    .select({ chapterId: memberChapters.chapterId })
    .from(memberChapters)
    .innerJoin(chapters, eq(chapters.id, memberChapters.chapterId))
    .innerJoin(regions, eq(regions.id, chapters.regionId))
    .where(
      and(
        eq(memberChapters.memberUserId, memberUserId),
        eq(chapters.active, true),
        eq(regions.active, true),
      ),
    );
}

function activeAdminChapterIdsForMember(memberUserId: string) {
    return db
      .select({ chapterId: chapterAdmins.chapterId })
      .from(chapterAdmins)
      .innerJoin(chapters, eq(chapters.id, chapterAdmins.chapterId))
      .innerJoin(regions, eq(regions.id, chapters.regionId))
      .where(
        and(
          eq(chapterAdmins.memberUserId, memberUserId),
          eq(chapters.active, true),
          eq(regions.active, true),
        ),
      );
}

function visibleAnnouncementsForMember(memberUserId: string) {
  return sql`${announcements.chapterId} IS NULL OR ${inArray(
    announcements.chapterId,
    activeChapterIdsForMember(memberUserId),
  )}`;
}

function visibleIncidentsForMember(memberUserId: string) {
  return sql`${incidents.chapterId} IS NULL OR ${inArray(
    incidents.chapterId,
    activeChapterIdsForMember(memberUserId),
  )}`;
}

app.use('/api/me', authenticateMember);
app.use('/api/me/*', authenticateMember);
app.use('/api/announcements', authenticateMember);
app.use('/api/announcements/*', authenticateMember);
app.use('/api/incidents', authenticateMember);
app.use('/api/incidents/*', authenticateMember);
app.use('/api/admin/*', authenticateMember);
app.use('/api/push/subscriptions', authenticateMember);
app.use('/api/push/deliveries/retry', authenticateMember);

app.get('/api/me', (c) => {
  const { id, callsign, role } = c.get('member');
  return c.json({ member: { id, callsign, role } });
});

app.get(
  '/api/admin/pending-accounts',
  requireChapterApprover,
  async (c) => {
    const member = c.get('member');
    const accounts = await db
      .select({
        callsign: pulangiAccounts.callsign,
        createdAt: pulangiAccounts.createdAt,
        chapterId: chapters.id,
        chapterName: chapters.name,
        regionCode: regions.code,
        regionName: regions.name,
      })
      .from(pulangiAccounts)
      .leftJoin(
        pulangiMembers,
        sql`${pulangiMembers.authUserId} = ${pulangiAccounts.id}::text`,
      )
      .leftJoin(chapters, eq(chapters.id, pulangiAccounts.requestedChapterId))
      .leftJoin(regions, eq(regions.id, chapters.regionId))
      .where(
        and(
          isNull(pulangiMembers.authUserId),
          member.role === 'ChapterAdmin'
            ? inArray(
                pulangiAccounts.requestedChapterId,
                activeAdminChapterIdsForMember(member.authUserId),
              )
            : undefined,
        ),
      )
      .orderBy(asc(pulangiAccounts.createdAt));

    return c.json({ accounts });
  },
);

const approvePendingAccountInput = z
  .object({
    callsign: callsignInput,
    memberId: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9_-]{2,31}$/),
  })
  .strict();

app.post(
  '/api/admin/pending-accounts/approve',
  requireChapterApprover,
  zValidator('json', approvePendingAccountInput),
  async (c) => {
    const { callsign: rawCallsign, memberId } = c.req.valid('json');
    const callsign = normalizeCallsign(rawCallsign);
    try {
      const result = await db.transaction(async (tx) => {
        const [account] = await tx
          .select({
            id: pulangiAccounts.id,
            callsign: pulangiAccounts.callsign,
            chapterId: pulangiAccounts.requestedChapterId,
          })
          .from(pulangiAccounts)
          .where(eq(pulangiAccounts.callsign, callsign))
          .limit(1);

        if (!account) return { error: 'not-found' as const };

        const approver = c.get('member');
        if (approver.role === 'Admin' && account.chapterId) {
          const [requestedChapter] = await tx
            .select({ id: chapters.id })
            .from(chapters)
            .innerJoin(regions, eq(regions.id, chapters.regionId))
            .where(
              and(
                eq(chapters.id, account.chapterId),
                eq(chapters.active, true),
                eq(regions.active, true),
              ),
            )
            .limit(1);
          if (!requestedChapter) {
            return { error: 'inactive-chapter' as const };
          }
        }

        if (approver.role === 'ChapterAdmin') {
          if (!account.chapterId) return { error: 'forbidden' as const };
          const [assignment] = await tx
            .select({ chapterId: chapterAdmins.chapterId })
            .from(chapterAdmins)
            .innerJoin(chapters, eq(chapters.id, chapterAdmins.chapterId))
            .innerJoin(regions, eq(regions.id, chapters.regionId))
            .where(
              and(
                eq(chapterAdmins.memberUserId, approver.authUserId),
                eq(chapterAdmins.chapterId, account.chapterId),
                eq(chapters.active, true),
                eq(regions.active, true),
              ),
            )
            .limit(1);
          if (!assignment) return { error: 'forbidden' as const };
        }

        const [approved] = await tx
          .insert(pulangiMembers)
          .values({
            authUserId: account.id,
            memberId,
            callsign: account.callsign,
            role: 'Responder',
            active: true,
          })
          .onConflictDoNothing({ target: pulangiMembers.authUserId })
          .returning({
            id: pulangiMembers.memberId,
            callsign: pulangiMembers.callsign,
            role: pulangiMembers.role,
          });

        if (!approved) return { error: 'already-approved' as const };

        if (account.chapterId) {
          await tx.insert(memberChapters).values({
            memberUserId: account.id,
            chapterId: account.chapterId,
            isPrimary: true,
          });
        }

        return { member: approved };
      });

      if ('error' in result) {
        if (result.error === 'not-found') {
          return c.json({ error: 'The account was not found.' }, 404);
        }
        if (result.error === 'forbidden') {
          return c.json(
            { error: 'This account is not assigned to your chapter.' },
            403,
          );
        }
        if (result.error === 'inactive-chapter') {
          return c.json(
            { error: 'The requested chapter is no longer active.' },
            422,
          );
        }
        return c.json(
          { error: 'This account has already been approved.' },
          409,
        );
      }

      return c.json({ member: result.member }, 201);
    } catch (error) {
      if (isMemberIdConflict(error)) {
        return c.json({ error: 'That member ID is already in use.' }, 409);
      }
      throw error;
    }
  },
);

app.get('/api/me/chapters', async (c) => {
  const member = c.get('member');
  const rows = await db
    .select({
      chapterId: chapters.id,
      code: chapters.code,
      name: chapters.name,
      isPrimary: memberChapters.isPrimary,
      joinedAt: memberChapters.joinedAt,
      regionId: regions.id,
      regionCode: regions.code,
      regionName: regions.name,
    })
    .from(memberChapters)
    .innerJoin(chapters, eq(chapters.id, memberChapters.chapterId))
    .innerJoin(regions, eq(regions.id, chapters.regionId))
    .where(
      and(
        eq(memberChapters.memberUserId, member.authUserId),
        eq(chapters.active, true),
        eq(regions.active, true),
      ),
    )
    .orderBy(
      desc(memberChapters.isPrimary),
      asc(regions.code),
      asc(chapters.name),
    );

  return c.json({
    chapters: rows.map((row) => ({
      ...row,
      joinedAt: row.joinedAt.toISOString(),
    })),
  });
});

const memberChapterInput = z
  .object({ chapterId: z.string().uuid() })
  .strict();

app.patch(
  '/api/me/chapters',
  zValidator('json', memberChapterInput),
  async (c) => {
    const member = c.get('member');
    const { chapterId } = c.req.valid('json');
    const [chapter] = await db
      .select({ id: chapters.id })
      .from(chapters)
      .innerJoin(regions, eq(regions.id, chapters.regionId))
      .where(
        and(
          eq(chapters.id, chapterId),
          eq(chapters.active, true),
          eq(regions.active, true),
        ),
      )
      .limit(1);

    if (!chapter) {
      return c.json({ error: 'An active chapter was not found.' }, 404);
    }

    await db.transaction(async (transaction) => {
      await transaction.execute(sql`
        SELECT auth_user_id
        FROM pulangi_members
        WHERE auth_user_id = ${member.authUserId}
        FOR UPDATE
      `);
      await transaction
        .delete(memberChapters)
        .where(eq(memberChapters.memberUserId, member.authUserId));
      await transaction.insert(memberChapters).values({
        memberUserId: member.authUserId,
        chapterId,
        isPrimary: true,
      });
    });

    return c.json({ chapterId, isPrimary: true });
  },
);

const announcementQuery = z
  .object({
    scope: z.enum(['all', 'national', 'chapter']).optional(),
    region: z
      .string()
      .trim()
      .max(12)
      .regex(/^[A-Z0-9-]+$/)
      .optional(),
  })
  .strict();

app.get(
  '/api/announcements',
  zValidator('query', announcementQuery),
  async (c) => {
    const { scope, region } = c.req.valid('query');
    const member = c.get('member');
    const filters = [visibleAnnouncementsForMember(member.authUserId)];
    if (scope === 'national') filters.push(isNull(announcements.chapterId));
    if (scope === 'chapter') filters.push(isNotNull(announcements.chapterId));
    if (region) {
      const [activeRegion] = await db
        .select({ id: regions.id })
        .from(regions)
        .where(and(eq(regions.code, region), eq(regions.active, true)))
        .limit(1);
      if (!activeRegion) {
        return c.json({ error: 'An active region was not found.' }, 404);
      }
      filters.push(
        sql`${announcements.chapterId} IS NULL OR ${inArray(
          announcements.chapterId,
          db
            .select({ chapterId: chapters.id })
            .from(chapters)
            .innerJoin(regions, eq(regions.id, chapters.regionId))
            .where(
              and(
                eq(regions.code, region),
                eq(regions.active, true),
                eq(chapters.active, true),
              ),
            ),
        )}`,
      );
    }
    const rows = await db
      .select({
        id: announcements.id,
        title: announcements.title,
        body: announcements.body,
        priority: announcements.priority,
        timestamp: announcements.createdAt,
        author: announcements.authorCallsign,
        role: announcements.authorRole,
        chapterId: announcements.chapterId,
        pinned: announcements.pinned,
        unread: sql<boolean>`${announcementReads.announcementId} IS NULL`,
      })
      .from(announcements)
      .leftJoin(
        announcementReads,
        and(
          eq(announcementReads.announcementId, announcements.id),
          eq(announcementReads.memberUserId, member.authUserId),
        ),
      )
      .where(and(...filters))
      .orderBy(desc(announcements.pinned), desc(announcements.createdAt))
      .limit(100);

    return c.json({
      announcements: rows.map((row) => ({
        ...row,
        timestamp: row.timestamp.toISOString(),
      })),
    });
  },
);

app.post('/api/announcements/read-all', async (c) => {
  const member = c.get('member');
  const updated = await db.transaction(async (transaction) => {
    const unreadRows = await transaction
      .select({ announcementId: announcements.id })
      .from(announcements)
      .leftJoin(
        announcementReads,
        and(
          eq(announcementReads.announcementId, announcements.id),
          eq(announcementReads.memberUserId, member.authUserId),
        ),
      )
      .where(
        and(
          isNull(announcementReads.announcementId),
          visibleAnnouncementsForMember(member.authUserId),
        ),
      );

    if (unreadRows.length === 0) return 0;

    const inserted = await transaction
      .insert(announcementReads)
      .values(
        unreadRows.map(({ announcementId }) => ({
          announcementId,
          memberUserId: member.authUserId,
        })),
      )
      .onConflictDoNothing()
      .returning({ announcementId: announcementReads.announcementId });
    return inserted.length;
  });

  return c.json({ updated });
});

const announcementInput = z
  .object({
    title: z.string().trim().min(1).max(120),
    body: z.string().trim().min(1).max(5000),
    priority: z.enum(['Urgent', 'General']),
    chapterId: z.string().uuid().nullable().optional(),
  })
  .strict();

async function deliverPendingPushes(
  announcementId: string,
  limit = 500,
): Promise<{
  attempted: number;
  sent: number;
  failed: number;
  removed: number;
}> {
  const pending = await db
    .select({
      deliveryId: pushDeliveries.id,
      subscriptionId: pushSubscriptions.id,
      endpoint: pushSubscriptions.endpoint,
      p256dh: pushSubscriptions.p256dh,
      auth: pushSubscriptions.auth,
      expirationTime: pushSubscriptions.expirationTime,
      title: announcements.title,
    })
    .from(pushDeliveries)
    .innerJoin(
      pushSubscriptions,
      eq(pushSubscriptions.id, pushDeliveries.subscriptionId),
    )
    .innerJoin(
      announcements,
      eq(announcements.id, pushDeliveries.announcementId),
    )
    .where(
      and(
        eq(pushDeliveries.announcementId, announcementId),
        eq(pushDeliveries.status, 'Pending'),
      ),
    )
    .orderBy(asc(pushDeliveries.createdAt))
    .limit(limit);

  let sent = 0;
  let failed = 0;
  let removed = 0;
  for (let index = 0; index < pending.length; index += 20) {
    const batch = pending.slice(index, index + 20);
    const results = await Promise.all(
      batch.map(async (delivery) => {
        try {
          await sendPushNotification(delivery, {
            title: 'REACT Philippines',
            body: delivery.title,
            url: '/members.html',
            tag: `ann-${announcementId.replace(/-/g, '').slice(0, 32)}`,
          });
          await db
            .update(pushDeliveries)
            .set({
              status: 'Sent',
              attempts: sql`${pushDeliveries.attempts} + 1`,
              lastErrorCode: null,
              sentAt: new Date(),
            })
            .where(eq(pushDeliveries.id, delivery.deliveryId));
          return 'sent' as const;
        } catch (error) {
          const statusCode = getPushErrorStatus(error);
          if (statusCode === 404 || statusCode === 410) {
            await db
              .delete(pushSubscriptions)
              .where(eq(pushSubscriptions.id, delivery.subscriptionId));
            return 'removed' as const;
          }

          await db
            .update(pushDeliveries)
            .set({
              status: 'Failed',
              attempts: sql`${pushDeliveries.attempts} + 1`,
              lastErrorCode: statusCode ?? null,
            })
            .where(eq(pushDeliveries.id, delivery.deliveryId));
          console.error('[pulangi-api] Push delivery failed', {
            statusCode: statusCode ?? 'network-error',
          });
          return 'failed' as const;
        }
      }),
    );
    sent += results.filter((result) => result === 'sent').length;
    failed += results.filter((result) => result === 'failed').length;
    removed += results.filter((result) => result === 'removed').length;
  }

  return { attempted: pending.length, sent, failed, removed };
}

app.post(
  '/api/announcements',
  requireAdmin,
  zValidator('json', announcementInput),
  async (c) => {
    const member = c.get('member');
    const input = c.req.valid('json');
    if (input.priority === 'Urgent' && !isPushConfigured) {
      return c.json(
        { error: 'Urgent announcements require configured Web Push keys.' },
        503,
      );
    }

    const chapterId = input.chapterId ?? null;
    if (chapterId) {
      const [chapter] = await db
        .select({ id: chapters.id })
        .from(chapters)
        .innerJoin(regions, eq(regions.id, chapters.regionId))
        .where(
          and(
            eq(chapters.id, chapterId),
            eq(chapters.active, true),
            eq(regions.active, true),
          ),
        )
        .limit(1);

      if (!chapter) {
        return c.json({ error: 'An active chapter was not found.' }, 422);
      }
    }

    const { created, queued } = await db.transaction(async (transaction) => {
      const [created] = await transaction
        .insert(announcements)
        .values({
          title: input.title,
          body: input.body,
          priority: input.priority,
          chapterId,
          authorUserId: member.authUserId,
          authorCallsign: member.callsign,
          authorRole: member.role,
        })
        .returning();

      if (input.priority !== 'Urgent') return { created, queued: 0 };

      const recipients = chapterId
        ? await transaction
            .select({ subscriptionId: pushSubscriptions.id })
            .from(pushSubscriptions)
            .innerJoin(
              pulangiMembers,
              and(
                eq(pulangiMembers.authUserId, pushSubscriptions.memberUserId),
                eq(pulangiMembers.active, true),
              ),
            )
            .innerJoin(
              memberChapters,
              and(
                eq(memberChapters.memberUserId, pulangiMembers.authUserId),
                eq(memberChapters.chapterId, chapterId),
              ),
            )
        : await transaction
            .select({ subscriptionId: pushSubscriptions.id })
            .from(pushSubscriptions)
            .innerJoin(
              pulangiMembers,
              and(
                eq(pulangiMembers.authUserId, pushSubscriptions.memberUserId),
                eq(pulangiMembers.active, true),
              ),
            );

      if (recipients.length > 0) {
        await transaction
          .insert(pushDeliveries)
          .values(
            recipients.map(({ subscriptionId }) => ({
              announcementId: created.id,
              subscriptionId,
            })),
          )
          .onConflictDoNothing();
      }

      return { created, queued: recipients.length };
    });

    const push =
      input.priority === 'Urgent'
        ? {
            queued,
            ...(await deliverPendingPushes(created.id)),
          }
        : undefined;

    return c.json(
      {
        announcement: {
          id: created.id,
          title: created.title,
          body: created.body,
          priority: created.priority,
          timestamp: created.createdAt.toISOString(),
          author: created.authorCallsign,
          role: created.authorRole,
          chapterId: created.chapterId,
          unread: true,
          pinned: created.pinned,
        },
        ...(push ? { push } : {}),
      },
      201,
    );
  },
);

const retryPushInput = z
  .object({
    announcementId: z.string().uuid(),
  })
  .strict();

app.post(
  '/api/push/deliveries/retry',
  requireAdmin,
  zValidator('json', retryPushInput),
  async (c) => {
    if (!isPushConfigured) {
      return c.json({ error: 'Web Push is not configured.' }, 503);
    }
    const { announcementId } = c.req.valid('json');
    const [announcement] = await db
      .select({ id: announcements.id, priority: announcements.priority })
      .from(announcements)
      .where(eq(announcements.id, announcementId))
      .limit(1);
    if (!announcement) {
      return c.json({ error: 'Announcement was not found.' }, 404);
    }
    if (announcement.priority !== 'Urgent') {
      return c.json(
        { error: 'Only urgent announcements have push deliveries.' },
        422,
      );
    }

    const retried = await db
      .update(pushDeliveries)
      .set({ status: 'Pending', lastErrorCode: null })
      .where(
        and(
          eq(pushDeliveries.announcementId, announcementId),
          eq(pushDeliveries.status, 'Failed'),
        ),
      )
      .returning({ id: pushDeliveries.id });
    const result = await deliverPendingPushes(announcementId);

    return c.json({ retried: retried.length, ...result });
  },
);

const pinInput = z.object({ pinned: z.boolean() }).strict();
const announcementIdInput = z.string().uuid();

app.patch(
  '/api/announcements/:id/pin',
  requireAdmin,
  zValidator('json', pinInput),
  async (c) => {
    const id = announcementIdInput.safeParse(c.req.param('id'));
    if (!id.success) {
      return c.json({ error: 'Announcement ID is invalid.' }, 400);
    }

    const [updated] = await db
      .update(announcements)
      .set({ pinned: c.req.valid('json').pinned })
      .where(eq(announcements.id, id.data))
      .returning({ id: announcements.id, pinned: announcements.pinned });

    if (!updated) {
      return c.json({ error: 'Announcement was not found.' }, 404);
    }
    return c.json(updated);
  },
);

app.delete('/api/announcements/:id', requireAdmin, async (c) => {
  const id = announcementIdInput.safeParse(c.req.param('id'));
  if (!id.success) {
    return c.json({ error: 'Announcement ID is invalid.' }, 400);
  }

  const [deleted] = await db
    .delete(announcements)
    .where(eq(announcements.id, id.data))
    .returning({ id: announcements.id });

  if (!deleted) {
    return c.json({ error: 'Announcement was not found.' }, 404);
  }
  return c.json({ deleted: true });
});

const incidentInput = z
  .object({
    chapterId: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(1).max(120),
    severity: z.enum(['Low', 'Moderate', 'High', 'Critical']),
    summary: z.string().trim().min(1).max(5000),
    locationText: z.string().trim().min(1).max(255),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
  })
  .strict()
  .refine(
    (input) =>
      (input.latitude === undefined || input.latitude === null) ===
      (input.longitude === undefined || input.longitude === null),
    { message: 'Latitude and longitude must be provided together.' },
  );

const incidentUpdateInput = z
  .object({
    status: z.enum(['Draft', 'Monitoring', 'Active', 'Resolved']).optional(),
    severity: z.enum(['Low', 'Moderate', 'High', 'Critical']).optional(),
  })
  .strict()
  .refine((input) => input.status !== undefined || input.severity !== undefined);

app.get('/api/incidents', async (c) => {
  const member = c.get('member');
  const rows = await db
    .select({
      id: incidents.id,
      chapterId: incidents.chapterId,
      title: incidents.title,
      status: incidents.status,
      severity: incidents.severity,
      summary: incidents.summary,
      locationText: incidents.locationText,
      latitude: incidents.latitude,
      longitude: incidents.longitude,
      publishedAt: incidents.publishedAt,
      createdAt: incidents.createdAt,
      reporterCallsign: pulangiMembers.callsign,
      acknowledged: sql<boolean>`${incidentAcknowledgements.incidentId} IS NOT NULL`,
    })
    .from(incidents)
    .innerJoin(
      pulangiMembers,
      eq(pulangiMembers.authUserId, incidents.reportedBy),
    )
    .leftJoin(
      incidentAcknowledgements,
      and(
        eq(incidentAcknowledgements.incidentId, incidents.id),
        eq(incidentAcknowledgements.memberUserId, member.authUserId),
      ),
    )
    .where(
      and(
        inArray(incidents.status, ['Monitoring', 'Active']),
        isNotNull(incidents.publishedAt),
        visibleIncidentsForMember(member.authUserId),
      ),
    )
    .orderBy(desc(incidents.publishedAt))
    .limit(100);

  return c.json({
    incidents: rows.map((row) => ({
      ...row,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    })),
  });
});

app.post(
  '/api/incidents',
  requireAdmin,
  zValidator('json', incidentInput),
  async (c) => {
    const member = c.get('member');
    const input = c.req.valid('json');
    const chapterId = input.chapterId ?? null;
    if (chapterId) {
      const [chapter] = await db
        .select({ id: chapters.id })
        .from(chapters)
        .innerJoin(regions, eq(regions.id, chapters.regionId))
        .where(
          and(
            eq(chapters.id, chapterId),
            eq(chapters.active, true),
            eq(regions.active, true),
          ),
        )
        .limit(1);

      if (!chapter) {
        return c.json({ error: 'An active chapter was not found.' }, 422);
      }
    }

    const [created] = await db
      .insert(incidents)
      .values({
        chapterId,
        title: input.title,
        severity: input.severity,
        summary: input.summary,
        locationText: input.locationText,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        reportedBy: member.authUserId,
      })
      .returning();

    return c.json(
      {
        incident: {
          id: created.id,
          chapterId: created.chapterId,
          title: created.title,
          status: created.status,
          severity: created.severity,
          summary: created.summary,
          locationText: created.locationText,
          latitude: created.latitude,
          longitude: created.longitude,
          publishedAt: null,
          createdAt: created.createdAt.toISOString(),
        },
      },
      201,
    );
  },
);

app.patch(
  '/api/incidents/:id',
  requireAdmin,
  zValidator('json', incidentUpdateInput),
  async (c) => {
    const id = announcementIdInput.safeParse(c.req.param('id'));
    if (!id.success) {
      return c.json({ error: 'Incident ID is invalid.' }, 400);
    }
    const input = c.req.valid('json');
    const [existing] = await db
      .select({
        id: incidents.id,
        status: incidents.status,
        publishedAt: incidents.publishedAt,
      })
      .from(incidents)
      .where(eq(incidents.id, id.data))
      .limit(1);
    if (!existing) {
      return c.json({ error: 'Incident was not found.' }, 404);
    }
    if (input.status === 'Resolved' && existing.status === 'Draft') {
      return c.json(
        { error: 'A draft incident must be published before resolution.' },
        422,
      );
    }

    const now = new Date();
    const changes: {
      status?: 'Draft' | 'Monitoring' | 'Active' | 'Resolved';
      severity?: 'Low' | 'Moderate' | 'High' | 'Critical';
      publishedAt?: Date | null;
      verifiedBy?: string | null;
      updatedAt: Date;
    } = { updatedAt: now };
    if (input.severity) changes.severity = input.severity;
    if (input.status) {
      changes.status = input.status;
      changes.publishedAt =
        input.status === 'Draft' ? null : (existing.publishedAt ?? now);
      changes.verifiedBy =
        input.status === 'Draft' ? null : c.get('member').authUserId;
    }

    const [updated] = await db
      .update(incidents)
      .set(changes)
      .where(eq(incidents.id, id.data))
      .returning();

    return c.json({
      incident: {
        id: updated.id,
        chapterId: updated.chapterId,
        title: updated.title,
        status: updated.status,
        severity: updated.severity,
        summary: updated.summary,
        locationText: updated.locationText,
        latitude: updated.latitude,
        longitude: updated.longitude,
        publishedAt: updated.publishedAt?.toISOString() ?? null,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  },
);

app.post('/api/incidents/:id/acknowledge', async (c) => {
  const id = announcementIdInput.safeParse(c.req.param('id'));
  if (!id.success) {
    return c.json({ error: 'Incident ID is invalid.' }, 400);
  }
  const member = c.get('member');
  const [incident] = await db
    .select({ id: incidents.id })
    .from(incidents)
    .where(
      and(
        eq(incidents.id, id.data),
        inArray(incidents.status, ['Monitoring', 'Active']),
        isNotNull(incidents.publishedAt),
        visibleIncidentsForMember(member.authUserId),
      ),
    )
    .limit(1);
  if (!incident) {
    return c.json({ error: 'Incident was not found.' }, 404);
  }

  const [acknowledgement] = await db
    .insert(incidentAcknowledgements)
    .values({ incidentId: incident.id, memberUserId: member.authUserId })
    .onConflictDoNothing()
    .returning({ acknowledgedAt: incidentAcknowledgements.acknowledgedAt });
  if (acknowledgement) {
    return c.json({
      acknowledged: true,
      acknowledgedAt: acknowledgement.acknowledgedAt.toISOString(),
    });
  }

  const [existingAcknowledgement] = await db
    .select({ acknowledgedAt: incidentAcknowledgements.acknowledgedAt })
    .from(incidentAcknowledgements)
    .where(
      and(
        eq(incidentAcknowledgements.incidentId, incident.id),
        eq(incidentAcknowledgements.memberUserId, member.authUserId),
      ),
    )
    .limit(1);

  if (!existingAcknowledgement) {
    throw new Error('Incident acknowledgement was not persisted.');
  }
  return c.json({
    acknowledged: true,
    acknowledgedAt: existingAcknowledgement.acknowledgedAt.toISOString(),
  });
});

const pushSubscriptionInput = z
  .object({
    memberId: z.string().trim().min(1).max(32),
    subscription: z
      .object({
        endpoint: z.string().url().refine(isAllowedPushEndpoint),
        expirationTime: z
          .number()
          .int()
          .positive()
          .max(8_640_000_000_000_000)
          .nullable()
          .optional(),
        keys: z
          .object({
            p256dh: z
              .string()
              .min(16)
              .max(256)
              .regex(/^[A-Za-z0-9_-]+$/),
            auth: z
              .string()
              .min(16)
              .max(256)
              .regex(/^[A-Za-z0-9_-]+$/),
          })
          .strict(),
      })
      .strict(),
  })
  .strict();

app.get('/api/push/public-key', (c) =>
  c.json({ enabled: isPushConfigured, publicKey: vapidPublicKey }),
);

app.post(
  '/api/push/subscriptions',
  zValidator('json', pushSubscriptionInput),
  async (c) => {
    const member = c.get('member');
    const { memberId, subscription } = c.req.valid('json');
    if (memberId !== member.id) {
      return c.json(
        { error: 'A subscription can only be registered to your member ID.' },
        403,
      );
    }

    const expirationTime =
      subscription.expirationTime == null
        ? null
        : new Date(subscription.expirationTime);
    const saved = await db.transaction(async (transaction) => {
      await transaction
        .insert(pushSubscriptions)
        .values({
          memberUserId: member.authUserId,
          endpoint: subscription.endpoint,
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
          expirationTime,
        })
        .onConflictDoNothing({ target: pushSubscriptions.endpoint });

      const [existing] = await transaction
        .select({
          id: pushSubscriptions.id,
          memberUserId: pushSubscriptions.memberUserId,
        })
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.endpoint, subscription.endpoint))
        .limit(1);
      if (!existing || existing.memberUserId !== member.authUserId) {
        return false;
      }

      await transaction
        .update(pushSubscriptions)
        .set({
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
          expirationTime,
          updatedAt: new Date(),
        })
        .where(eq(pushSubscriptions.id, existing.id));
      return true;
    });

    if (!saved) {
      return c.json(
        { error: 'That push endpoint is already registered to another member.' },
        409,
      );
    }
    return c.json({ subscribed: true });
  },
);

const deletePushSubscriptionInput = z
  .object({ endpoint: z.string().url().refine(isAllowedPushEndpoint) })
  .strict();

app.delete(
  '/api/push/subscriptions',
  zValidator('json', deletePushSubscriptionInput),
  async (c) => {
    const member = c.get('member');
    const { endpoint } = c.req.valid('json');
    const deleted = await db
      .delete(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.memberUserId, member.authUserId),
          eq(pushSubscriptions.endpoint, endpoint),
        ),
      )
      .returning({ id: pushSubscriptions.id });
    return c.json({ removed: deleted.length > 0 });
  },
);

app.onError((error, c) => {
  console.error('[pulangi-api] Request failed', error);
  return c.json({ error: 'The request could not be completed.' }, 500);
});

app.notFound((c) => c.json({ error: 'API route was not found.' }, 404));

export default app;
