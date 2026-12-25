import { config } from 'dotenv';
import { Pool } from 'pg';
import { isValidCallsign, normalizeCallsign } from '../src/callsign';
import { hashPassword } from '../src/server/auth-crypto';

config({ path: '.env.local' });
config();

function readOption(name: string) {
  const index = process.argv.indexOf(`--${name}`);
  return index < 0 ? undefined : process.argv[index + 1];
}

function readHidden(prompt: string): Promise<string> {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    throw new Error('Run this command in an interactive terminal.');
  }

  process.stdout.write(prompt);
  input.setRawMode(true);
  input.resume();

  return new Promise((resolve, reject) => {
    let value = '';
    const finish = () => {
      input.removeListener('data', onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write('\n');
    };
    const onData = (chunk: Buffer | string) => {
      for (const character of chunk.toString()) {
        if (character === '\u0003') {
          finish();
          reject(new Error('Password reset cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          finish();
          resolve(value);
          return;
        }
        if (character === '\u007f' || character === '\b') {
          value = value.slice(0, -1);
        } else if (character >= ' ') {
          value += character;
        }
      }
    };
    input.on('data', onData);
  });
}

async function main() {
  const callsignOption = readOption('callsign');
  const callsign = callsignOption ? normalizeCallsign(callsignOption) : '';
  if (!isValidCallsign(callsign)) {
    throw new Error(
      '--callsign must be 2–10 letters, numbers, hyphens, or slashes.',
    );
  }

  const password = await readHidden('New password: ');
  const confirmation = await readHidden('Confirm password: ');
  if (password.length < 8 || password.length > 128) {
    throw new Error('Password must be 8–128 characters.');
  }
  if (password !== confirmation) {
    throw new Error('Passwords do not match.');
  }

  const connectionString = process.env.DATABASE_URL_UNPOOLED;
  if (!connectionString) {
    throw new Error('DATABASE_URL_UNPOOLED is required to reset a password.');
  }

  const credentials = await hashPassword(password);
  const pool = new Pool({ connectionString, max: 1 });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query<{ id: string }>(
      'SELECT id FROM pulangi_accounts WHERE callsign = $1 FOR UPDATE',
      [callsign],
    );
    const account = result.rows[0];
    if (!account) {
      throw new Error('No account was found for that callsign.');
    }

    await client.query(
      `UPDATE pulangi_accounts
       SET password_salt = $1, password_hash = $2
       WHERE id = $3`,
      [credentials.salt, credentials.hash, account.id],
    );
    await client.query(
      'DELETE FROM pulangi_sessions WHERE account_id = $1',
      [account.id],
    );
    await client.query(
      'DELETE FROM pulangi_auth_attempts WHERE callsign = $1',
      [callsign],
    );
    await client.query('COMMIT');
    console.log(`Password reset for ${callsign}; existing sessions were revoked.`);
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Could not roll back the password reset transaction.', rollbackError);
    }
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Password reset could not be completed.',
  );
  process.exitCode = 1;
});
