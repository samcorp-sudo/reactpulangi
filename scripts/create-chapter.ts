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
  const regionCode = readOption('region')?.trim().toUpperCase();
  const code = readOption('code')?.trim().toUpperCase();
  const name = readOption('name')?.trim();
  const description = readOption('description')?.trim() || null;
  const callsignOption = readOption('coordinator-callsign');
  const coordinatorCallsign = callsignOption
    ? normalizeCallsign(callsignOption)
    : null;
  const contactUrl = readOption('contact-url')?.trim() || null;

  if (!regionCode || !/^[A-Z0-9-]{1,12}$/.test(regionCode)) {
    throw new Error('--region must be a valid region code, such as NCR or CALABARZON.');
  }
  if (!code || !/^[A-Z0-9-]{1,32}$/.test(code)) {
    throw new Error('--code must be 1–32 letters, numbers, or hyphens.');
  }
  if (!name || name.length > 120) {
    throw new Error('--name must be 1–120 characters.');
  }
  if (description && description.length > 2000) {
    throw new Error('--description must be 2,000 characters or fewer.');
  }
  if (
    coordinatorCallsign &&
    !isValidCallsign(coordinatorCallsign)
  ) {
    throw new Error(
      '--coordinator-callsign must be 2–10 letters, numbers, hyphens, or slashes.',
    );
  }
  if (contactUrl) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(contactUrl);
    } catch {
      throw new Error('--contact-url must be a valid HTTPS URL.');
    }
    if (parsedUrl.protocol !== 'https:') {
      throw new Error('--contact-url must be a valid HTTPS URL.');
    }
  }

  const connectionString = process.env.DATABASE_URL_UNPOOLED;
  if (!connectionString) {
    throw new Error('DATABASE_URL_UNPOOLED is required to create a chapter.');
  }

  const pool = new Pool({ connectionString, max: 1 });
  try {
    const region = await pool.query<{ id: string }>(
      'SELECT id FROM regions WHERE code = $1 AND active = true LIMIT 1',
      [regionCode],
    );
    if (!region.rows[0]) {
      throw new Error('No active region was found for that region code.');
    }

    await pool.query(
      `INSERT INTO chapters
        (region_id, code, name, description, coordinator_callsign, contact_url)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        region.rows[0].id,
        code,
        name,
        description,
        coordinatorCallsign,
        contactUrl,
      ],
    );
    console.log(`Created ${name} (${code}) in ${regionCode}.`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Chapter could not be created.',
  );
  process.exitCode = 1;
});
