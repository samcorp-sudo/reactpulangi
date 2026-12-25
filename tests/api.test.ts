import assert from 'node:assert/strict';
import test from 'node:test';

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:1/test';
}
process.env.PULANGI_ALLOWED_ORIGINS =
  'http://localhost:5174,http://127.0.0.1:5174';

const { default: app } = await import('../src/server/index.ts');

test('requires member authentication for the announcements API', async () => {
  const response = await app.request('/api/announcements', {
    headers: { Origin: 'http://localhost:5174' },
  });

  assert.equal(response.status, 401);
});

test('rejects browser origins outside the configured allowlist', async () => {
  const response = await app.request('/api/announcements', {
    headers: { Origin: 'https://untrusted.example' },
  });

  assert.equal(response.status, 403);
});

test('allows an approved browser preflight without a user token', async () => {
  const response = await app.request('/api/announcements', {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://localhost:5174',
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'authorization',
    },
  });

  assert.equal(response.status, 204);
  assert.equal(
    response.headers.get('access-control-allow-origin'),
    'http://localhost:5174',
  );
});

test('rejects callsigns longer than ten characters before database access', async () => {
  const response = await app.request('/api/auth/signup', {
    method: 'POST',
    headers: {
      Origin: 'http://localhost:5174',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      callsign: 'REACTCALL11',
      password: 'A secure password',
    }),
  });

  assert.equal(response.status, 400);
});

test('rejects callsign characters outside the allowed format', async () => {
  const response = await app.request('/api/auth/signup', {
    method: 'POST',
    headers: {
      Origin: 'http://localhost:5174',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      callsign: 'REACT 01',
      password: 'A secure password',
    }),
  });

  assert.equal(response.status, 400);
});
