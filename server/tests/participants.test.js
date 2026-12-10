const assert = require('node:assert/strict');
const { once } = require('node:events');
const { after, before, test } = require('node:test');
const { randomBytes, randomUUID } = require('node:crypto');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
const { createApp } = require('../src/app');
const { connectDatabase, disconnectDatabase, isDatabaseReady } = require('../src/config/database');
const Event = require('../src/models/event');
const Organization = require('../src/models/organization');
const Registration = require('../src/models/registration');
const { createTokenService } = require('../src/services/auth-token');

let mongo;
let server;
let endpoint;
let owner;
let other;
let event;
let otherEvent;
let alex;
let jordan;
let rina;
const authConfig = { secret: randomBytes(32), expiresIn: 3600 };
const tokens = createTokenService(authConfig);

function createEvent(org, slug) {
  return Event.create({
    name: 'Design Expo', slug, organizationId: org.id, category: 'Workshop', date: '2090-01-12',
    startTime: '2090-01-12T10:00:00Z', endTime: '2090-01-12T12:00:00Z', timeZone: 'Asia/Kolkata',
    eventMode: 'offline', venue: 'Studio Hall', description: 'An event for designers.',
    organizerDetails: { name: org.name }, contactInformation: { email: org.email },
    ticketCategories: [{ id: 'general', name: 'General', quantity: 8 }, { id: 'vip', name: 'VIP', quantity: 8 }],
    formFields: [{ id: 'notes', label: 'Current notes', type: 'textarea' }],
  });
}

function participant(overrides) {
  return Registration.create({
    eventId: event.id, organizationId: owner.id, registrationId: 'EF-' + randomUUID(),
    ticketCategoryId: 'general', ticketCategoryName: 'General', participantEmail: 'visitor@example.test',
    ...overrides,
  });
}

before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await connectDatabase({ uri: mongo.getUri(), dbName: 'eventflow_participants_test' });
  [owner, other] = await Organization.create(['owner', 'other'].map((name) => ({
    name, email: name + '@example.test', phone: '+91 98765 43210', passwordHash: '$2b$12$' + 'a'.repeat(53),
  })));
  event = await createEvent(owner, 'design-expo');
  otherEvent = await createEvent(owner, 'other-expo');
  alex = await participant({
    participantName: 'Alex Rao', participantEmail: 'alex@example.test', participantPhone: '+91 (98765) 43210',
    createdAt: new Date('2090-01-11T20:00:00Z'), emailStatus: 'sent',
    requestId: randomUUID(), submissionFingerprint: 'private-field',
    formSnapshot: [
      { id: 'notes', label: 'Original notes', type: 'textarea' },
      { id: 'tracks', label: 'Tracks', type: 'checkbox', options: ['Talk', 'Workshop'] },
      { id: 'score', label: '=Score', type: 'text' },
      { id: 'prefixed', label: "'=Score", type: 'text' },
      { id: 'duplicate', label: 'Email', type: 'text' },
      { id: 'number', label: 'Rating', type: 'number' },
    ],
    answers: [
      { fieldId: 'notes', value: 'Quote "first", then\r\nsecond line' },
      { fieldId: 'tracks', value: ['Talk', 'Workshop'] },
      { fieldId: 'score', value: '  ＝1+1' },
      { fieldId: 'prefixed', value: 'Distinct answer' },
      { fieldId: 'duplicate', value: '=2+2' },
      { fieldId: 'number', value: 0 },
    ],
  });
  jordan = await participant({ participantName: 'Jordan Shah', participantEmail: 'jordan@example.test',
    ticketCategoryId: 'vip', ticketCategoryName: 'VIP', createdAt: new Date('2090-01-12T04:00:00Z') });
  rina = await participant({ participantName: 'Rina Das', participantEmail: 'rina@example.test',
    createdAt: new Date('2090-01-12T19:00:00Z'),
    formSnapshot: [{ id: 'notes', label: 'Current notes', type: 'textarea' }],
    answers: [{ fieldId: 'notes', value: 'A current answer' }],
  });
  await participant({ organizationId: other.id, participantName: 'Other organization', participantEmail: 'private@example.test' });
  server = createApp({ clientOrigin: 'http://localhost:5173', isDatabaseReady, authConfig }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  endpoint = 'http://127.0.0.1:' + server.address().port + '/api/events/';
}, { timeout: 120000 });

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await disconnectDatabase();
  if (mongo) await mongo.stop();
});

async function request(path = '', query = {}, { user = owner, eventId = event.id } = {}) {
  const url = endpoint + eventId + '/participants' + path + '?' + new URLSearchParams(query);
  return fetch(url, { headers: user ? { Authorization: 'Bearer ' + tokens.issue(user.id) } : {} });
}

async function list(query) {
  const response = await request('', query);
  assert.equal(response.status, 200);
  return response.json();
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        cell += '"';
        index++;
      } else quoted = !quoted;
    } else if (!quoted && [',', '\r'].includes(character)) {
      row.push(cell);
      cell = '';
      if (character === '\r') {
        rows.push(row);
        row = [];
        if (text[index + 1] === '\n') index++;
      }
    } else cell += character;
  }
  return rows;
}

test('searches name, email and formatted phone numbers and treats punctuation literally', async () => {
  assert.deepEqual((await list({ search: 'ALEx' })).participants.map(({ id }) => id), [alex.id]);
  assert.deepEqual((await list({ search: 'jordan@example' })).participants.map(({ id }) => id), [jordan.id]);
  assert.deepEqual((await list({ search: '9876543210' })).participants.map(({ id }) => id), [alex.id]);
  assert.deepEqual((await list({ search: '.*' })).participants, []);
  assert.deepEqual((await list({ search: 'private@example' })).participants, []);
});

test('combines category and date filters and paginates only the matching records', async () => {
  const dateFilter = { from: '2090-01-11T18:30:00Z', before: '2090-01-12T18:30:00Z' };
  assert.deepEqual((await list(dateFilter)).participants.map(({ id }) => id), [jordan.id, alex.id]);
  assert.deepEqual((await list({ ticketCategoryId: 'general' })).participants.map(({ id }) => id), [rina.id, alex.id]);
  assert.deepEqual((await list({ ...dateFilter, ticketCategoryId: 'general', search: 'Alex' })).participants.map(({ id }) => id), [alex.id]);
  const page = await list({ ...dateFilter, limit: 1, page: 2 });
  assert.deepEqual(page.participants.map(({ id }) => id), [alex.id]);
  assert.deepEqual(page.pagination, { page: 2, limit: 1, total: 2, totalPages: 2 });
  assert.equal((await request('', { from: dateFilter.before, before: dateFilter.from })).status, 400);
  assert.equal((await request('', { limit: 101 })).status, 400);
});

test('returns saved participant details without exposing internal delivery or retry metadata', async () => {
  const listing = await list({ search: 'Alex' });
  assert.equal(Object.hasOwn(listing.participants[0], 'answers'), false);
  const response = await request('/' + alex.id);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  const { participant: record } = await response.json();
  assert.equal(record.registrationId, alex.registrationId);
  assert.equal(record.participantPhone, '+91 (98765) 43210');
  assert.equal(record.emailStatus, 'sent');
  assert.equal(record.formSnapshot[0].label, 'Original notes');
  assert.deepEqual(record.answers[1].value, ['Talk', 'Workshop']);
  for (const field of ['requestId', 'submissionFingerprint', 'emailAttemptedAt', 'organizationId', 'eventId']) {
    assert.equal(Object.hasOwn(record, field), false);
  }
  assert.equal((await request('/' + alex.id, {}, { eventId: otherEvent.id })).status, 404);
  assert.equal((await request('/invalid-id')).status, 404);
});

test('exports filtered participants with saved-label columns, quoted data, and inert formula-like text', async () => {
  const query = { ticketCategoryId: 'general', from: '2090-01-11T18:30:00Z', before: '2090-01-12T18:30:00Z' };
  const response = await request('/export', query);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Content-Type'), /^text\/csv/);
  assert.match(response.headers.get('Content-Disposition'), /design-expo-participants\.csv/);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  const [headers, ...rows] = parseCsv(await response.text());
  assert.equal(rows.length, 1);
  assert.equal(new Set(headers).size, headers.length);
  const [record] = rows.map((row) => Object.fromEntries(headers.map((heading, i) => [heading, row[i]])));
  assert.equal(record['Registration ID'], alex.registrationId);
  assert.equal(record.Phone, "'+91 (98765) 43210");
  assert.equal(record['Original notes'], 'Quote "first", then\r\nsecond line');
  assert.equal(record['Current notes'], '');
  assert.equal(record.Tracks, '["Talk","Workshop"]');
  assert.equal(record["'=Score"], "'  ＝1+1");
  assert.equal(record["'=Score (2)"], 'Distinct answer');
  assert.equal(record['Email'], 'alex@example.test');
  assert.equal(record['Email (2)'], "'=2+2");
  assert.equal(record.Rating, '0');

  const all = await request('/export');
  assert.equal(parseCsv(await all.text()).length, 4);
  const empty = await request('/export', { search: 'missing' });
  assert.equal(parseCsv(await empty.text()).length, 1);
});

test('requires authorization for participant lists, detail views, and CSV exports', async () => {
  for (const path of ['', '/' + alex.id, '/export']) {
    assert.equal((await request(path, {}, { user: null })).status, 401);
    const foreign = await request(path, {}, { user: other });
    assert.equal(foreign.status, 404);
    assert.equal(foreign.headers.has('Content-Disposition'), false);
  }
});
