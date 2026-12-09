const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { after, before, test } = require('node:test');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const { createApp } = require('../src/app');
const { connectDatabase, disconnectDatabase, isDatabaseReady } = require('../src/config/database');
const { createTokenService } = require('../src/services/auth-token');
const { createImageService, maxImageSize } = require('../src/services/image-service');
const Organization = require('../src/models/organization');

const authConfig = { secret: randomBytes(32), expiresIn: 3600 };
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aVO0AAAAASUVORK5CYII=', 'base64');
const uploads = [];
let providerFails = false;
const images = createImageService({
  async upload(buffer, publicId) {
    if (providerFails) throw new Error('private provider diagnostic');
    uploads.push({ buffer, publicId });
    return { secure_url: `https://res.cloudinary.com/eventflow-test/image/upload/${publicId}.png`, public_id: publicId };
  },
  async remove() {},
});
let mongo;
let server;
let noProviderServer;
let base;
let token;
let organization;

function imageForm(purpose, buffer = png, mimeType = 'image/png') {
  const body = new FormData();
  body.append('purpose', purpose);
  body.append('image', new Blob([buffer], { type: mimeType }), 'upload.png');
  return body;
}

function signupForm(email, buffer = png) {
  const body = new FormData();
  for (const [key, value] of Object.entries({
    name: 'Studio With a Logo', email, phone: '+91 98765 43210',
    password: 'A local test password', logo: '', description: '',
  })) body.set(key, value);
  body.set('logoImage', new Blob([buffer], { type: 'image/png' }), 'org-logo.png');
  return body;
}

async function request(path, { body, bearer = token } = {}, endpoint = base) {
  const json = body && !(body instanceof FormData);
  const response = await fetch(endpoint + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(bearer && { Authorization: `Bearer ${bearer}` }),
      ...(json && { 'Content-Type': 'application/json' }),
    },
    body: json ? JSON.stringify(body) : body,
  });
  return { status: response.status, data: await response.json() };
}

async function startTestApp(media) {
  const config = { clientOrigin: 'http://localhost:5173', isDatabaseReady, authConfig };
  if (media) config.images = media;
  const listener = createApp(config).listen(0, '127.0.0.1');
  await once(listener, 'listening');
  return listener;
}

function address(listener) {
  return `http://127.0.0.1:${listener.address().port}/api`;
}

before(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDatabase({ uri: mongo.getUri(), dbName: 'eventflow_uploads_test' });
  organization = await Organization.create({
    name: 'Studio', email: 'studio@example.test', phone: '+91 98765 43210',
    passwordHash: '$2b$12$' + 'a'.repeat(53),
  });
  token = createTokenService(authConfig).issue(organization.id);
  server = await startTestApp(images);
  base = address(server);
}, { timeout: 120000 });

after(async () => {
  for (const listener of [server, noProviderServer]) {
    if (listener) await new Promise((resolve) => listener.close(resolve));
  }
  try {
    await disconnectDatabase();
  } finally {
    if (mongo) await mongo.stop();
  }
});

test('requires authentication before accepting event image data', async () => {
  const result = await request('/uploads/image', { body: imageForm('event-banner'), bearer: null });
  assert.equal(result.status, 401);
  assert.equal(uploads.length, 0);
});

test('uploads banner and landing images using server-generated organization paths', async () => {
  const banner = await request('/uploads/image', { body: imageForm('event-banner') });
  const landing = await request('/uploads/image', { body: imageForm('landing-page') });
  assert.equal(banner.status, 201, JSON.stringify(banner.data));
  assert.equal(landing.status, 201, JSON.stringify(landing.data));
  assert.match(banner.data.url, new RegExp(`/eventflow/${organization.id}/event-banner/`));
  assert.match(landing.data.url, new RegExp(`/eventflow/${organization.id}/landing-page/`));
  assert.deepEqual(uploads[0].buffer, png);

  const event = await request('/events', { body: {
    name: 'Upload verification', description: 'A workshop with an uploaded banner.', category: 'Workshop',
    date: '2030-01-12', startTime: '2030-01-12T12:00:00Z', endTime: '2030-01-12T14:00:00Z',
    timeZone: 'UTC', eventMode: 'offline', venue: 'Studio',
    organizerDetails: { name: organization.name }, contactInformation: { email: organization.email },
    banner: banner.data.url,
  } });
  assert.equal(event.status, 201);
  const reread = await request(`/events/${event.data.event.id}`);
  assert.equal(reread.data.event.banner, banner.data.url);
});

test('accepts exactly 5 MB and rejects oversized files, spoofed types, SVG and invalid multipart uploads', async () => {
  const atLimit = Buffer.alloc(maxImageSize);
  png.copy(atLimit);
  const accepted = await request('/uploads/image', { body: imageForm('event-logo', atLimit) });
  assert.equal(accepted.status, 201);

  const count = uploads.length;
  const large = Buffer.alloc(maxImageSize + 1);
  png.copy(large);
  const over = await request('/uploads/image', { body: imageForm('event-logo', large) });
  assert.equal(over.status, 413);
  assert.match(over.data.errors.image, /5 MB/);
  const spoof = await request('/uploads/image', { body: imageForm('event-logo', Buffer.from('not an image')) });
  assert.equal(spoof.status, 415);
  const svg = await request('/uploads/image', { body: imageForm('event-logo', Buffer.from('<svg/>'), 'image/svg+xml') });
  assert.equal(svg.status, 415);
  const wrongPurpose = await request('/uploads/image', { body: imageForm('../another-organization') });
  assert.equal(wrongPurpose.status, 400);

  const duplicate = imageForm('event-logo');
  duplicate.append('image', new Blob([png], { type: 'image/png' }), 'second.png');
  assert.equal((await request('/uploads/image', { body: duplicate })).status, 400);
  assert.equal((await request('/uploads/image', { body: { purpose: 'event-banner' } })).status, 400);
  assert.equal(uploads.length, count);
});

test('saves and returns an uploaded signup logo while handling invalid and duplicate requests', async () => {
  const email = 'logo@example.test';
  const signup = await request('/auth/register', { body: signupForm(email), bearer: null });
  assert.equal(signup.status, 201, JSON.stringify(signup.data));
  assert.match(signup.data.organization.logo, /\/eventflow\/signup\/organization-logo\//);
  assert.equal((await Organization.findOne({ email })).logo, signup.data.organization.logo);
  const profile = await request('/auth/me', { bearer: signup.data.token });
  assert.equal(profile.data.organization.logo, signup.data.organization.logo);

  const count = uploads.length;
  assert.equal((await request('/auth/register', { body: signupForm(email), bearer: null })).status, 409);
  const invalid = await request('/auth/register', {
    body: signupForm('invalid-logo@example.test', Buffer.from('not an image')), bearer: null,
  });
  assert.equal(invalid.status, 415);
  assert.ok(invalid.data.errors.logo);
  assert.equal(await Organization.countDocuments({ email: 'invalid-logo@example.test' }), 0);
  assert.equal(uploads.length, count);
});

test('reports unavailable storage safely when configuration or an upload fails', async () => {
  noProviderServer = await startTestApp();
  const unavailable = await request('/uploads/image', { body: imageForm('event-banner') }, address(noProviderServer));
  assert.equal(unavailable.status, 503);

  providerFails = true;
  try {
    const failed = await request('/uploads/image', { body: imageForm('event-logo') });
    assert.equal(failed.status, 502);
    assert.doesNotMatch(JSON.stringify(failed.data), /private provider diagnostic/);
  } finally {
    providerFails = false;
  }
});
