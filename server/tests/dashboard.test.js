const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { after, before, test } = require('node:test');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const { createApp } = require('../src/app');
const { connectDatabase, disconnectDatabase, isDatabaseReady } = require('../src/config/database');
const Organization = require('../src/models/organization');
const Event = require('../src/models/event');
const Registration = require('../src/models/registration');
const { createTokenService } = require('../src/services/auth-token');

const authConfig = { secret: randomBytes(32), expiresIn: 3600 };
const tokens = createTokenService(authConfig);
const testTime = Date.now();
let mongo;
let server;
let endpoint;
let first;
let second;

async function dashboard(organization) {
  const response = await fetch(endpoint, {
    headers: organization ? { Authorization: `Bearer ${tokens.issue(organization.id)}` } : {},
  });
  return { status: response.status, headers: response.headers, data: await response.json() };
}

async function createEvent(organization, slug, day, status) {
  const startTime = new Date(testTime + day * 24 * 60 * 60 * 1000);
  return Event.create({
    organizationId: organization.id,
    name: slug.replaceAll('-', ' '),
    slug,
    description: 'Sample event for dashboard verification.',
    category: 'Workshop',
    date: startTime.toISOString().slice(0, 10),
    startTime,
    endTime: new Date(+startTime + 90 * 60 * 1000),
    timeZone: 'UTC',
    eventMode: 'offline',
    venue: 'Studio Hall',
    organizerDetails: { name: organization.name },
    contactInformation: { email: organization.email },
    status,
  });
}

before(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDatabase({ uri: mongo.getUri(), dbName: 'eventflow_dashboard_test' });
  [first, second] = await Organization.create(['primary', 'secondary'].map((name) => ({
    name, email: `${name}@example.test`, phone: '+91 98765 43210', passwordHash: '$2b$12$' + 'a'.repeat(53),
  })));
  server = createApp({ clientOrigin: 'http://localhost:5173', isDatabaseReady, authConfig }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  endpoint = `http://127.0.0.1:${server.address().port}/api/dashboard/stats`;
}, { timeout: 120000 });

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  try {
    await disconnectDatabase();
  } finally {
    if (mongo) await mongo.stop();
  }
});

test('protects the dashboard and returns zero counts for an empty organization', async () => {
  assert.equal((await dashboard()).status, 401);
  const response = await dashboard(first);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(response.data, {
    stats: { totalEvents: 0, activeEvents: 0, totalRegistrations: 0 },
    upcomingEvents: [], pastEvents: [], recentRegistrations: [],
  });
});

test('counts, sorts and limits the owner’s events and registration data', async () => {
  const [active, draft, ended, , foreign] = await Promise.all([
    createEvent(first, 'active-event', 1, 'published'),
    createEvent(first, 'draft-event', 2, 'draft'),
    createEvent(first, 'past-event', -1, 'published'),
    createEvent(first, 'cancelled-event', 3, 'cancelled'),
    createEvent(second, 'foreign-event', 1, 'published'),
  ]);
  await Promise.all([4, 5, 6, 7].map((days) => createEvent(first, `draft-${days}`, days, 'draft')));

  const registration = {
    participantName: 'Demo Visitor', participantEmail: 'visitor@example.test',
    participantPhone: '+91 98765 43210', ticketCategoryId: 'general', ticketCategoryName: 'General',
  };
  await Registration.create([
    { ...registration, organizationId: first.id, eventId: ended.id, registrationId: 'EF-old', createdAt: new Date(testTime - 1000) },
    { ...registration, organizationId: first.id, eventId: active.id, registrationId: 'EF-new', createdAt: new Date(testTime) },
    { ...registration, organizationId: second.id, eventId: foreign.id, registrationId: 'EF-foreign' },
  ]);

  const result = (await dashboard(first)).data;
  assert.deepEqual(result.stats, { totalEvents: 8, activeEvents: 1, totalRegistrations: 2 });
  assert.deepEqual(result.upcomingEvents.map(({ slug }) => slug), [active.slug, draft.slug, 'draft-4', 'draft-5', 'draft-6']);
  assert.deepEqual(result.pastEvents.map(({ slug }) => slug), [ended.slug]);
  assert.deepEqual(result.recentRegistrations.map(({ registrationId }) => registrationId), ['EF-new', 'EF-old']);
  assert.equal(result.recentRegistrations[0].eventName, active.name);
  assert.equal(result.recentRegistrations[0].participantPhone, undefined);
  assert.equal(result.recentRegistrations[0].answers, undefined);

  const other = (await dashboard(second)).data;
  assert.deepEqual(other.stats, { totalEvents: 1, activeEvents: 1, totalRegistrations: 1 });
  assert.deepEqual(other.upcomingEvents.map(({ id }) => id), [foreign.id]);
  assert.deepEqual(other.recentRegistrations.map(({ registrationId }) => registrationId), ['EF-foreign']);
});
