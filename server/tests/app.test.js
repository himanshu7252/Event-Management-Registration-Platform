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

test('sets defensive headers and accepts preflight only for the configured frontend', async () => {
  const response = await fetch(baseUrl + '/api/health');
  assert.equal(response.headers.get('X-Powered-By'), null);
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(response.headers.get('X-Frame-Options'), 'SAMEORIGIN');
  assert.equal(response.headers.get('Strict-Transport-Security'), null);
  for (const origin of [clientOrigin, 'https://other.example']) {
    const preflight = await fetch(baseUrl + '/api/events/test', { method: 'OPTIONS', headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'PATCH',
      'Access-Control-Request-Headers': 'authorization,content-type',
    } });
    assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin === clientOrigin ? clientOrigin : null);
    if (origin === clientOrigin) assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /Authorization/i);
  }
});

test('uses HSTS in production mode', async () => {
  const productionServer = createApp({
    clientOrigin, isDatabaseReady: () => true, authConfig: { secret: randomBytes(32), expiresIn: 60 }, production: true,
  }).listen(0, '127.0.0.1');
  await once(productionServer, 'listening');
  try {
    const response = await fetch('http://127.0.0.1:' + productionServer.address().port + '/api/health');
    assert.match(response.headers.get('Strict-Transport-Security'), /max-age=/);
  } finally {
    await new Promise((resolve) => productionServer.close(resolve));
  }
});

test('limits public registration attempts before reaching the database', async () => {
  for (let attempt = 0; attempt <= 60; attempt++) {
    const response = await fetch(baseUrl + '/api/public/events/demo-event/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    });
    assert.equal(response.status, attempt < 60 ? 400 : 429);
    await response.json();
  }
  assert.equal((await fetch(baseUrl + '/api/health')).status, 200);
});

test('returns a sanitized 400 for a malformed encoded URL', async () => {
  const response = await fetch(baseUrl + '/api/public/events/%E0%A4%A');
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { message: 'The request URL is invalid.' });
});
