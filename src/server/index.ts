import { attachDatabasePool } from '@neon/functions';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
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
  pulangiAccounts,
  pulangiAuthAttempts,
  announcementReads,
  announcements,
  pulangiMembers,
  pulangiSessions,
} from './db/schema';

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
  role: 'Admin' | 'Responder';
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

const callsignInput = z
  .string()
  .trim()
  .refine(isValidCallsign);
const signupInput = z
  .object({
    callsign: callsignInput,
    password: z.string().min(8).max(128),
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

app.post(
  '/api/auth/signup',
  zValidator('json', signupInput, (result, c) => {
    if (!result.success) {
      return c.json(
        {
          error:
            'Use a 2–10 character callsign and a password of at least 8 characters.',
        },
        400,
      );
    }
  }),
  async (c) => {
    const { callsign: rawCallsign, password } = c.req.valid('json');
    const callsign = normalizeCallsign(rawCallsign);
    const credentials = await hashPassword(password);

    try {
      await db.insert(pulangiAccounts).values({
        callsign,
        passwordSalt: credentials.salt,
        passwordHash: credentials.hash,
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
          'Account created. A group administrator must activate your member access before you can sign in.',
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
            'Your account is awaiting activation by a group administrator.',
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
      { error: 'Your account does not yet have active Pulangi member access.' },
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

app.use('/api/me', authenticateMember);
app.use('/api/announcements', authenticateMember);
app.use('/api/announcements/*', authenticateMember);

app.get('/api/me', (c) => {
  const { id, callsign, role } = c.get('member');
  return c.json({ member: { id, callsign, role } });
});

app.get('/api/announcements', async (c) => {
  const member = c.get('member');
  const rows = await db
    .select({
      id: announcements.id,
      title: announcements.title,
      body: announcements.body,
      priority: announcements.priority,
      timestamp: announcements.createdAt,
      author: announcements.authorCallsign,
      role: announcements.authorRole,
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
    .orderBy(desc(announcements.pinned), desc(announcements.createdAt))
    .limit(100);

  return c.json({
    announcements: rows.map((row) => ({
      ...row,
      timestamp: row.timestamp.toISOString(),
    })),
  });
});

app.post('/api/announcements/read-all', async (c) => {
  const member = c.get('member');
  const unreadRows = await db
    .select({ announcementId: announcements.id })
    .from(announcements)
    .leftJoin(
      announcementReads,
      and(
        eq(announcementReads.announcementId, announcements.id),
        eq(announcementReads.memberUserId, member.authUserId),
      ),
    )
    .where(isNull(announcementReads.announcementId));

  if (unreadRows.length > 0) {
    await db
      .insert(announcementReads)
      .values(
        unreadRows.map(({ announcementId }) => ({
          announcementId,
          memberUserId: member.authUserId,
        })),
      )
      .onConflictDoNothing();
  }

  return c.json({ updated: unreadRows.length });
});

const announcementInput = z
  .object({
    title: z.string().trim().min(1).max(120),
    body: z.string().trim().min(1).max(5000),
    priority: z.enum(['Urgent', 'General']),
  })
  .strict();

app.post(
  '/api/announcements',
  requireAdmin,
  zValidator('json', announcementInput),
  async (c) => {
    const member = c.get('member');
    const input = c.req.valid('json');
    const [created] = await db
      .insert(announcements)
      .values({
        ...input,
        authorUserId: member.authUserId,
        authorCallsign: member.callsign,
        authorRole: member.role,
      })
      .returning();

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
          unread: true,
          pinned: created.pinned,
        },
      },
      201,
    );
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

app.onError((error, c) => {
  console.error('[pulangi-api] Request failed', error);
  return c.json({ error: 'The request could not be completed.' }, 500);
});

app.notFound((c) => c.json({ error: 'API route was not found.' }, 404));

export default app;
