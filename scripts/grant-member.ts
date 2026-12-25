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

  if (!memberId || !/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(memberId)) {
    throw new Error('--member-id must be 3–32 letters, numbers, hyphens, or underscores.');
  }
  if (!isValidCallsign(callsign)) {
    throw new Error(
      '--callsign must be 2–10 letters, numbers, hyphens, or slashes.',
    );
  }
  if (role !== 'Admin' && role !== 'Responder') {
    throw new Error('--role must be Admin or Responder.');
  }

  const connectionString = process.env.DATABASE_URL_UNPOOLED;
  if (!connectionString) {
    throw new Error('DATABASE_URL_UNPOOLED is required to grant member access.');
  }

  const pool = new Pool({ connectionString, max: 1 });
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

    console.log(`Granted ${role} access to ${memberId} (${callsign}).`);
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
