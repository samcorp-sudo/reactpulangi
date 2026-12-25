import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../src/server/auth-crypto.ts';
import { isValidCallsign, normalizeCallsign } from '../src/callsign.ts';

test('passwords are stored as salted hashes and verify correctly', async () => {
  const credentials = await hashPassword('A secure password');

  assert.notEqual(credentials.hash, 'A secure password');
  assert.notEqual(credentials.salt, '');
  assert.equal(
    await verifyPassword(
      'A secure password',
      credentials.salt,
      credentials.hash,
    ),
    true,
  );
  assert.equal(
    await verifyPassword(
      'A different password',
      credentials.salt,
      credentials.hash,
    ),
    false,
  );
});

test('callsigns normalize consistently and session tokens are stored as digests', () => {
  assert.equal(normalizeCallsign('  react-01 '), 'REACT-01');
  assert.equal(isValidCallsign('REACT-1234'), true);
  assert.equal(isValidCallsign('REACT-12345'), false);
  assert.equal(isValidCallsign('R1'), true);
  assert.equal(isValidCallsign('R'), false);
  assert.notEqual(hashSessionToken('session-token'), 'session-token');
});
