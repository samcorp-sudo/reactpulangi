import { config } from 'dotenv';
import { Pool } from 'pg';
import { isValidCallsign, normalizeCallsign } from '../src/callsign';

config({ path: '.env.local' });
config();

function readOption(name: string) {
  const index = process.argv.indexOf(`--${name}`);
  return index < 0 ? undefined : process.argv[index + 1];
}

async function main() {
  const memberId = readOption('member-id')?.trim().toUpperCase();
  const callsignOption = readOption('callsign');
  const callsign = callsignOption ? normalizeCallsign(callsignOption) : '';
  const role = readOption('role') ?? 'Responder';
  const chapterId = readOption('chapter-id')?.trim();

  if (!memberId || !/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(memberId)) {
    throw new Error('--member-id must be 3–32 letters, numbers, hyphens, or underscores.');
  }
  if (!isValidCallsign(callsign)) {
    throw new Error(
      '--callsign must be 2–10 letters, numbers, hyphens, or slashes.',
    );
  }
  if (!['Admin', 'ChapterAdmin', 'Responder'].includes(role)) {
    throw new Error('--role must be Admin, ChapterAdmin, or Responder.');
  }
  if (role === 'ChapterAdmin' && !chapterId) {
    throw new Error('--chapter-id is required for a ChapterAdmin.');
  }
  if (chapterId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(chapterId)) {
    throw new Error('--chapter-id must be a valid chapter UUID.');
  }
  if (role !== 'ChapterAdmin' && chapterId) {
    throw new Error('--chapter-id can only be used with --role ChapterAdmin.');
  }

  const connectionString = process.env.DATABASE_URL_UNPOOLED;
  if (!connectionString) {
    throw new Error('DATABASE_URL_UNPOOLED is required to grant member access.');
  }

  const pool = new Pool({ connectionString, max: 1 });
  try {
    await pool.query('BEGIN');
    try {
      const result = await pool.query<{ id: string }>(
        `SELECT id
         FROM pulangi_accounts
         WHERE callsign = $1
         LIMIT 1`,
        [callsign],
      );
      const authUser = result.rows[0];
      if (!authUser) {
        throw new Error('No account was found for that callsign.');
      }

      await pool.query(
        `INSERT INTO pulangi_members (auth_user_id, member_id, callsign, role, active)
         VALUES ($1, $2, $3, $4::pulangi_member_role, true)
         ON CONFLICT (auth_user_id)
         DO UPDATE SET
           member_id = EXCLUDED.member_id,
           callsign = EXCLUDED.callsign,
           role = EXCLUDED.role,
           active = true`,
        [authUser.id, memberId, callsign, role],
      );

      if (role === 'ChapterAdmin') {
        const chapter = await pool.query(
          `SELECT chapters.id
           FROM chapters
           INNER JOIN regions ON regions.id = chapters.region_id
           WHERE chapters.id = $1
             AND chapters.active = true
             AND regions.active = true`,
          [chapterId],
        );
        if (!chapter.rowCount) {
          throw new Error('--chapter-id must refer to an active chapter.');
        }

        await pool.query(
          `INSERT INTO chapter_admins (member_user_id, chapter_id)
           VALUES ($1, $2)
           ON CONFLICT (member_user_id, chapter_id)
           DO NOTHING`,
          [authUser.id, chapterId],
        );
      }

      await pool.query('COMMIT');
    } catch (error) {
      await pool.query('ROLLBACK');
      throw error;
    }

    console.log(
      role === 'ChapterAdmin'
        ? `Granted ChapterAdmin access to ${memberId} (${callsign}) for chapter ${chapterId}.`
        : `Granted ${role} access to ${memberId} (${callsign}).`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Member access could not be granted.',
  );
  process.exitCode = 1;
});
