import { attachDatabasePool } from '@neon/functions';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Hono, type MiddlewareHandler } from 'hono';
import { cors } from 'hono/cors';
import { zValidator } from '@hono/zod-validator';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { Pool } from 'pg';
import { z } from 'zod';
import {
  announcementReads,
  announcements,
  pulangiMembers,
} from './db/schema';

const databaseUrl = process.env.DATABASE_URL;
const authBaseUrl = process.env.NEON_AUTH_BASE_URL;
const jwksUrl = process.env.NEON_AUTH_JWKS_URL;

if (!databaseUrl) throw new Error('DATABASE_URL is required');
if (!authBaseUrl || !jwksUrl) {
  throw new Error('Managed Neon Auth must be enabled for this branch');
}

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
const jwks = createRemoteJWKSet(new URL(jwksUrl));
const issuer = new URL(authBaseUrl).origin;

type Member = {
  id: string;
  authUserId: string;
  callsign: string;
  role: 'Admin' | 'Responder';
};

type ApiEnvironment = {
  Variables: {
    member: Member;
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

const authenticateMember: MiddlewareHandler<ApiEnvironment> = async (
  c,
  next,
) => {
  const authorization = c.req.header('Authorization');
  if (!authorization?.toLowerCase().startsWith('bearer ')) {
    return c.json({ error: 'Sign in is required.' }, 401);
  }

  let userId: string;
  try {
    const verified = await jwtVerify(authorization.slice(7), jwks, {
      issuer,
    });
    if (typeof verified.payload.sub !== 'string') {
      return c.json({ error: 'The sign-in token is invalid.' }, 401);
    }
    userId = verified.payload.sub;
  } catch {
    return c.json({ error: 'Your session is invalid or has expired.' }, 401);
  }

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
        eq(pulangiMembers.authUserId, userId),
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

app.use('/api/*', authenticateMember);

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
