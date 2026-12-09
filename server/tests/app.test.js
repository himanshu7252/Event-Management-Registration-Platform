const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const { after, before, test } = require('node:test');
const { createApp } = require('../src/app');

const clientOrigin = 'http://localhost:5173';
let server;
let baseUrl;
let databaseReady = true;

before(async () => {
  server = createApp({
    clientOrigin, isDatabaseReady: () => databaseReady, authConfig: { secret: randomBytes(32), expiresIn: 60 },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

test('returns the health response to the configured frontend', async () => {
  const response = await fetch(`${baseUrl}/api/health`, { headers: { Origin: clientOrigin } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), clientOrigin);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('omits CORS permission for a different browser origin', async () => {
  const response = await fetch(`${baseUrl}/api/health`, { headers: { Origin: 'https://other.example' } });
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  await response.json();
});

test('returns a JSON 400 for a malformed request body', async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{',
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { message: 'Send a valid JSON request.' });
});

test('returns a JSON 404 for an unknown route', async () => {
  const response = await fetch(`${baseUrl}/api/unknown`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { message: 'This route was not found.' });
});

test('returns 503 while the database is unavailable', async () => {
  databaseReady = false;
  try {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { status: 'unavailable' });
  } finally {
    databaseReady = true;
  }
});
