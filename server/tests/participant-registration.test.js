const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { after, before, test } = require('node:test');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
const { createApp } = require('../src/app');
const { connectDatabase, disconnectDatabase, isDatabaseReady } = require('../src/config/database');
const Event = require('../src/models/event');
const Organization = require('../src/models/organization');
const Registration = require('../src/models/registration');

let mongo;
let server;
let endpoint;
let organization;

const timedEvent = {
  date: '2090-02-02', startTime: '2090-02-02T10:00:00Z', endTime: '2090-02-02T12:00:00Z',
};
const fields = [
  { id: 'name', label: 'Full name', type: 'text', required: true },
  { id: 'phone', label: 'Contact phone', type: 'phone' },
  { id: 'tracks', label: 'Tracks', type: 'checkbox', required: true, options: ['Design', 'Engineering'] },
];
const categories = [
  { id: 'general', name: 'General', quantity: 2, registeredCount: 0 },
  { id: 'student', name: 'Student Pass', quantity: 2, registeredCount: 0 },
];

before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await connectDatabase({ uri: mongo.getUri(), dbName: 'eventflow_participant_test' });
  organization = await Organization.create({
    name: 'Event Studio', email: 'studio@example.test', phone: '+91 98765 43210',
    passwordHash: '$2b$12$' + 'a'.repeat(53),
  });
  const authConfig = { secret: randomBytes(32), expiresIn: 3600 };
  server = createApp({ clientOrigin: 'http://localhost:5173', isDatabaseReady, authConfig }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  endpoint = 'http://127.0.0.1:' + server.address().port + '/api/public/events/';
}, { timeout: 120000 });

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  try {
    await disconnectDatabase();
  } finally {
    if (mongo) await mongo.stop();
  }
});

function event(slug, overrides = {}) {
  return Event.create({
    ...timedEvent, slug, name: 'Design Expo', organizationId: organization.id, category: 'Workshop',
    eventMode: 'offline', venue: 'Studio Hall', description: 'A community workshop.',
    organizerDetails: { name: 'Event Studio' }, contactInformation: { email: 'studio@example.test' },
    status: 'published', registrationsOpen: true, maxRegistrations: 3,
    ticketCategories: categories, formFields: fields, ...overrides,
  });
}

function submission(overrides = {}) {
  return {
    ticketCategoryId: 'general',
    participantEmail: '  Visitor@Example.test  ',
    answers: [
      { fieldId: 'name', value: '  Alex Example  ' },
      { fieldId: 'phone', value: '+91 98765 43210' },
      { fieldId: 'tracks', value: ['Design', 'Engineering'] },
    ],
    ...overrides,
  };
}

async function register(slug, body) {
  const response = await fetch(endpoint + slug + '/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  return { status: response.status, data: await response.json(), cache: response.headers.get('Cache-Control') };
}

test('reserves a seat and stores normalized answers, searchable details and an independent form snapshot', async () => {
  const draft = await event('stored-registration');
  const result = await register(draft.slug, submission());
  assert.equal(result.status, 201, JSON.stringify(result.data));
  assert.equal(result.cache, 'no-store');
  assert.match(result.data.registration.registrationId, /^EF-[a-f0-9-]{36}$/);
  assert.deepEqual(Object.keys(result.data.registration).sort(), ['eventName', 'registrationId', 'ticketCategoryName']);
  assert.equal(result.data.registration.ticketCategoryName, 'General');

  const stored = await Registration.findOne({ registrationId: result.data.registration.registrationId }).lean();
  assert.equal(String(stored.eventId), draft.id);
  assert.equal(String(stored.organizationId), organization.id);
  assert.equal(stored.participantEmail, 'visitor@example.test');
  assert.equal(stored.participantName, 'Alex Example');
  assert.equal(stored.participantPhone, '+91 98765 43210');
  assert.equal(stored.ticketCategoryId, 'general');
  assert.deepEqual(stored.answers, submission().answers.map(({ fieldId, value }) => ({
    fieldId, value: typeof value === 'string' ? value.trim() : value,
  })));
  assert.equal(stored.emailStatus, 'pending');
  assert.deepEqual(stored.formSnapshot, draft.toObject().formFields);

  const saved = await Event.findById(draft.id).lean();
  assert.equal(saved.registeredCount, 1);
  assert.equal(saved.__v, draft.__v + 1);
  assert.deepEqual(saved.ticketCategories.map(({ registeredCount }) => registeredCount), [1, 0]);
  await Event.updateOne({ _id: draft.id, 'formFields.id': 'name' }, { $set: { 'formFields.$.label': 'Attendee name' } });
  const snapshot = await Registration.findById(stored._id).lean();
  assert.equal(snapshot.formSnapshot.find(({ id }) => id === 'name').label, 'Full name');
});

test('rejects malformed answers, unavailable choices and tickets from outside the event', async () => {
  const draft = await event('invalid-submission');
  const invalid = await register(draft.slug, submission({ participantEmail: 'invalid', answers: [
    { fieldId: 'phone', value: '12' }, { fieldId: 'tracks', value: ['Unavailable'] },
  ] }));
  assert.equal(invalid.status, 400, JSON.stringify(invalid.data));
  assert.deepEqual(Object.keys(invalid.data.errors).sort(), ['answer.name', 'answer.phone', 'answer.tracks', 'participantEmail']);
  for (const body of [
    submission({ ticketCategoryId: 'not-in-event' }), submission({ ticketCategoryId: '' }),
  ]) {
    const response = await register(draft.slug, body);
    assert.equal(response.status, 400);
    assert.ok(response.data.errors.ticketCategoryId);
  }
  assert.equal((await register(draft.slug, submission({ formFields: [] }))).status, 400);
  assert.equal(await Registration.countDocuments({ eventId: draft.id }), 0);
  assert.equal((await Event.findById(draft.id)).registeredCount, 0);
});

test('enforces visibility, manual closure, registration windows, and the event end time', async () => {
  for (const [state, overrides, status] of [
    ['draft', { status: 'draft' }, 404],
    ['cancelled', { status: 'cancelled' }, 404],
    ['closed', { registrationsOpen: false }, 409],
    ['scheduled', { registrationStartDate: '2080-01-01T00:00:00Z' }, 409],
    ['deadline', { registrationEndDate: '2000-01-01T00:00:00Z' }, 409],
    ['ended', { date: '2000-01-01', startTime: '2000-01-01T00:00:00Z', endTime: '2000-01-01T01:00:00Z' }, 409],
  ]) {
    const draft = await event('registration-' + state, overrides);
    const response = await register(draft.slug, submission());
    assert.equal(response.status, status, state + ': ' + JSON.stringify(response.data));
    assert.equal((await Event.findById(draft.id)).registeredCount, 0);
    assert.equal(await Registration.countDocuments({ eventId: draft.id }), 0);
  }
});

test('rejects a sold-out category while another category still has spaces', async () => {
  const draft = await event('category-sold-out', { ticketCategories: [{ ...categories[0], quantity: 1 }, categories[1]] });
  assert.equal((await register(draft.slug, submission())).status, 201);
  const fullCategory = await register(draft.slug, submission());
  assert.equal(fullCategory.status, 409);
  assert.ok(fullCategory.data.errors.ticketCategoryId);
  assert.equal((await register(draft.slug, submission({ ticketCategoryId: 'student' }))).status, 201);
  assert.equal((await Event.findById(draft.id)).registeredCount, 2);
  assert.equal(await Registration.countDocuments({ eventId: draft.id }), 2);
});

test('concurrent submissions respect both the shared limit and every category limit', async () => {
  const draft = await event('concurrent-capacity');
  const responses = await Promise.all(Array.from({ length: 10 }, (_, index) => register(draft.slug,
    submission({ ticketCategoryId: categories[index % categories.length].id, participantEmail: 'visitor-' + index + '@example.test' }))));
  assert.equal(responses.filter(({ status }) => status === 201).length, 3, JSON.stringify(responses));
  assert.equal(responses.filter(({ status }) => status === 409).length, 7);
  const receipts = responses.filter(({ status }) => status === 201).map(({ data }) => data.registration.registrationId);
  assert.equal(new Set(receipts).size, 3);
  const saved = await Event.findById(draft.id).lean();
  assert.equal(saved.registeredCount, 3);
  for (const category of saved.ticketCategories) {
    assert.ok(category.registeredCount <= category.quantity);
    assert.equal(category.registeredCount, await Registration.countDocuments({
      eventId: draft.id, ticketCategoryId: category.id,
    }));
  }
});

test('retries with an identical request ID return one receipt and consume one seat', async () => {
  const draft = await event('registration-request-retry', { maxRegistrations: 1 });
  const body = submission({ requestId: randomUUID() });
  const [one, two] = await Promise.all([register(draft.slug, body), register(draft.slug, body)]);
  assert.deepEqual([one.status, two.status].sort(), [200, 201], JSON.stringify([one, two]));
  assert.deepEqual(one.data, two.data);
  assert.equal(await Registration.countDocuments({ eventId: draft.id }), 1);
  assert.equal((await Event.findById(draft.id)).registeredCount, 1);
  const conflict = await register(draft.slug, { ...body, participantEmail: 'other@example.test' });
  assert.equal(conflict.status, 409);
  await Event.updateOne({ _id: draft.id }, { $set: { registrationsOpen: false } });
  const replay = await register(draft.slug, body);
  assert.equal(replay.status, 200);
  assert.deepEqual(replay.data, one.data);
});

test('rolls back the inserted registration and both seat counters if the transaction fails', async (context) => {
  const draft = await event('rollback-registration');
  const save = Registration.prototype.save;
  const failure = context.mock.method(Registration.prototype, 'save', async function (...args) {
    const result = await save.apply(this, args);
    if (String(this.eventId) === draft.id) throw new Error('Injected failure after the transactional insert');
    return result;
  });

  const body = submission({ requestId: randomUUID() });
  const response = await register(draft.slug, body);
  assert.equal(response.status, 500, JSON.stringify(response.data));
  assert.equal(await Registration.countDocuments({ eventId: draft.id }), 0);
  const unchanged = await Event.findById(draft.id).lean();
  assert.equal(unchanged.registeredCount, 0);
  assert.equal(unchanged.__v, draft.__v);
  assert.ok(unchanged.ticketCategories.every(({ registeredCount }) => registeredCount === 0));
  failure.mock.restore();
  assert.equal((await register(draft.slug, body)).status, 201);
});
