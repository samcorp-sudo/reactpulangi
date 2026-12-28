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

test('protects chapter assignments and incident routes with member auth', async () => {
  const chapterResponse = await app.request('/api/me/chapters');
  const incidentResponse = await app.request('/api/incidents');
  const publishResponse = await app.request('/api/incidents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Test report',
      severity: 'High',
      summary: 'A test incident',
      locationText: 'Test location',
    }),
  });

  assert.equal(chapterResponse.status, 401);
  assert.equal(incidentResponse.status, 401);
  assert.equal(publishResponse.status, 401);
});

test('protects pending account approval routes with member authentication', async () => {
  const listResponse = await app.request('/api/admin/pending-accounts');
  const approveResponse = await app.request(
    '/api/admin/pending-accounts/approve',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ callsign: 'REACT-01', memberId: 'RPH-001' }),
    },
  );

  assert.equal(listResponse.status, 401);
  assert.equal(approveResponse.status, 401);
});

test('validates public chapter region filters before querying the database', async () => {
  const response = await app.request('/api/chapters?region=lowercase');

  assert.equal(response.status, 400);
});

test('exposes only the public push key and its availability state', async () => {
  const response = await app.request('/api/push/public-key');

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    enabled: false,
    publicKey: null,
  });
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
      chapterId: '00000000-0000-4000-8000-000000000000',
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
      chapterId: '00000000-0000-4000-8000-000000000000',
    }),
  });

  assert.equal(response.status, 400);
});

test('requires a chapter when creating an account', async () => {
  const response = await app.request('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      callsign: 'REACT-01',
      password: 'A secure password',
    }),
  });

  assert.equal(response.status, 400);
});
