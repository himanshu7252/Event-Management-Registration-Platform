const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { after, before, test } = require('node:test');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const { createApp } = require('../src/app');
const { readAuthConfig } = require('../src/config/auth');
const { connectDatabase, disconnectDatabase, isDatabaseReady } = require('../src/config/database');
const Organization = require('../src/models/organization');
const { createTokenService } = require('../src/services/auth-token');

const secret = randomBytes(32).toString('base64url');
const authConfig = readAuthConfig({ JWT_SECRET: secret, JWT_EXPIRES_IN: '1h' });
const origin = 'http://localhost:5173';
const details = {
  name: 'Example Organization',
  email: ' ORGANIZER@example.test ',
  phone: '+91 98765 43210',
  password: 'A test password with space',
  logo: 'https://images.example.test/logo.png',
  description: 'An organization for integration tests.',
};
let mongo;
let server;
let endpoint;
let organization;
let token;

before(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDatabase({ uri: mongo.getUri(), dbName: 'eventflow_auth_test' });
  server = createApp({ clientOrigin: origin, isDatabaseReady, authConfig }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  endpoint = `http://127.0.0.1:${server.address().port}/api/auth`;
}, { timeout: 120000 });

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  try {
    await disconnectDatabase();
  } finally {
    if (mongo) await mongo.stop();
  }
});

async function request(path, { body, bearer } = {}) {
  const response = await fetch(endpoint + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Origin: origin,
      ...(body && { 'Content-Type': 'application/json' }),
      ...(bearer && { Authorization: `Bearer ${bearer}` }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, headers: response.headers, data: await response.json() };
}

test('validates JWT startup configuration and reads numeric expiry in seconds', () => {
  assert.throws(() => readAuthConfig({ JWT_SECRET: 'short' }), /JWT_SECRET/);
  assert.throws(() => readAuthConfig({ JWT_SECRET: secret, JWT_EXPIRES_IN: '0s' }), /JWT_EXPIRES_IN/);
  assert.equal(readAuthConfig({ JWT_SECRET: secret, JWT_EXPIRES_IN: '3600' }).expiresIn, 3600);
});

test('registers with HTTP 201 and saves a bcrypt hash without exposing it', async () => {
  const response = await request('/register', { body: details });
  assert.equal(response.status, 201, JSON.stringify(response.data));
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  ({ token, organization } = response.data);
  assert.equal(organization.email, 'organizer@example.test');
  assert.equal(organization.logo, details.logo);
  assert.equal(organization.passwordHash, undefined);
  const saved = await Organization.findById(organization.id).select('+passwordHash');
  assert.equal(bcrypt.getRounds(saved.passwordHash), 12);
  assert.ok(await bcrypt.compare(details.password, saved.passwordHash));
  const claims = jwt.decode(token);
  assert.equal(claims.sub, organization.id);
  assert.equal(claims.exp - claims.iat, 3600);
  assert.equal(claims.email, undefined);
  assert.equal(claims.passwordHash, undefined);
});

test('accepts a blank signup logo and returns a field error for an invalid logo URL', async () => {
  const valid = await request('/register', { body: { ...details, email: 'no-logo@example.test', logo: '' } });
  assert.equal(valid.status, 201);
  assert.equal(valid.data.organization.logo, '');

  const invalid = await request('/register', { body: { ...details, email: 'bad-logo@example.test', logo: 'not a URL' } });
  assert.equal(invalid.status, 400);
  assert.ok(invalid.data.errors.logo);
});

test('returns HTTP 409 for a normalized duplicate and concurrent signups', async () => {
  assert.equal((await request('/register', { body: { ...details, email: 'organizer@EXAMPLE.test' } })).status, 409);

  const cleanRegistration = { ...details, email: 'concurrent@example.test' };
  const responses = await Promise.all([
    request('/register', { body: cleanRegistration }),
    request('/register', { body: cleanRegistration }),
  ]);
  assert.deepEqual(responses.map(({ status }) => status).sort(), [201, 409]);
  assert.equal(await Organization.countDocuments({ email: cleanRegistration.email }), 1);
});

test('returns HTTP 400 for malformed fields, oversized Unicode passwords and unexpected keys', async () => {
  const invalidEmail = await request('/register', { body: { ...details, email: 'invalid' } });
  assert.equal(invalidEmail.status, 400);
  assert.ok(invalidEmail.data.errors.email);
  const invalidPassword = await request('/register', { body: { ...details, password: 'short' } });
  assert.equal(invalidPassword.status, 400);
  assert.ok(invalidPassword.data.errors.password);
  const longPassword = await request('/register', { body: { ...details, password: '🔑'.repeat(19) } });
  assert.equal(longPassword.status, 400);
  assert.ok(longPassword.data.errors.password);
  const injected = await request('/register', { body: { ...details, isActive: false } });
  assert.equal(injected.status, 400);
  assert.ok(injected.data.errors.body);
});

test('returns HTTP 200 for correct login and the same HTTP 401 for wrong or unknown credentials', async () => {
  const login = await request('/login', { body: { email: details.email, password: details.password } });
  assert.equal(login.status, 200);
  assert.deepEqual(login.data.organization, organization);
  assert.ok(login.data.token);

  const wrong = await request('/login', { body: { email: details.email, password: 'incorrect' } });
  const unknown = await request('/login', { body: { email: 'missing@example.test', password: 'incorrect' } });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(wrong.data, unknown.data);
});

test('uses only JWT identity for the current organization', async () => {
  const response = await request('/me?organizationId=111111111111111111111111', { bearer: token });
  assert.equal(response.status, 200);
  assert.deepEqual(response.data, { organization });
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});

test('rejects missing, tampered, expired, and incorrectly scoped tokens', async () => {
  const [header, payload, signature] = token.split('.');
  const tampered = [header, payload, (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1)].join('.');
  const expired = createTokenService({ ...authConfig, expiresIn: -1 }).issue(organization.id);
  const options = { algorithm: 'HS256', issuer: 'eventflow', audience: 'eventflow-api', subject: organization.id };
  const unexpiring = jwt.sign({}, secret, options);
  const wrongAudience = jwt.sign({}, secret, { ...options, audience: 'different-api', expiresIn: 60 });
  for (const bearer of [undefined, tampered, expired, unexpiring, wrongAudience]) {
    const response = await request('/me', { bearer });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('WWW-Authenticate'), 'Bearer');
  }
});

test('blocks current access and login for inactive organizations', async () => {
  await Organization.updateOne({ _id: organization.id }, { $set: { isActive: false } });
  assert.equal((await request('/me', { bearer: token })).status, 401);
  assert.equal((await request('/login', { body: { email: details.email, password: details.password } })).status, 401);
});

test('rate limits repeated credential submissions before validation and hashing', async () => {
  const attempts = await Promise.all(Array.from({ length: 26 }, () => request('/login', { body: {} })));
  const limited = attempts.find(({ status }) => status === 429);
  assert.ok(limited);
  assert.equal(limited.headers.get('Cache-Control'), 'no-store');
});
