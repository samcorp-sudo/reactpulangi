import { config } from 'dotenv';
import { Pool } from 'pg';

config({ path: '.env.local' });
config();

function readOption(name: string) {
  const index = process.argv.indexOf(`--${name}`);
  return index < 0 ? undefined : process.argv[index + 1];
}

async function main() {
  const email = readOption('email')?.trim().toLowerCase();
  const memberId = readOption('member-id')?.trim().toUpperCase();
  const callsign = readOption('callsign')?.trim().toUpperCase();
  const role = readOption('role') ?? 'Responder';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Provide a valid --email for an existing verified auth account.');
  }
  if (!memberId || !/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(memberId)) {
    throw new Error('--member-id must be 3–32 letters, numbers, hyphens, or underscores.');
  }
  if (!callsign || !/^[A-Z0-9][A-Z0-9/-]{1,31}$/.test(callsign)) {
    throw new Error('--callsign must be 2–32 letters, numbers, hyphens, or slashes.');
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
       FROM neon_auth."user"
       WHERE lower(email) = $1 AND email_verified = true
       LIMIT 1`,
      [email],
    );
    const authUser = result.rows[0];
    if (!authUser) {
      throw new Error('No verified Neon Auth account was found for that email.');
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
