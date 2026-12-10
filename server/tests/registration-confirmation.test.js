const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { after, before, test } = require('node:test');
const { setTimeout: sleep } = require('node:timers/promises');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
const nodemailer = require('nodemailer');
const { createApp } = require('../src/app');
const { connectDatabase, disconnectDatabase, isDatabaseReady } = require('../src/config/database');
const { EmailConfigurationError, readEmailConfig } = require('../src/config/email');
const Event = require('../src/models/event');
const Organization = require('../src/models/organization');
const Registration = require('../src/models/registration');
const { createConfirmationEmailSender, createSmtpTransport } = require('../src/services/confirmation-email');
const { registrationConfirmation } = require('../src/templates/registration-confirmation');
const { startSmtpInbox } = require('./helpers/smtp-inbox');

const clientOrigin = 'http://localhost:5173';
const sender = 'tickets@example.test';
const rejectedAddress = 'reject@example.test';
let database;
let api;
let inbox;
let origin;
let owner;

before(async () => {
  database = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await connectDatabase({ uri: database.getUri(), dbName: 'eventflow_confirmation_test' });
  owner = await Organization.create({ name: 'Studio', email: 'studio@example.test', phone: '+91 98765 43210',
    passwordHash: '$2b$12$' + 'a'.repeat(53) });
  inbox = await startSmtpInbox({ rejectedAddress });
  const transporter = nodemailer.createTransport({
    host: '127.0.0.1', port: inbox.port, ignoreTLS: true, connectionTimeout: 3000, socketTimeout: 3000,
  });
  const sendConfirmation = createConfirmationEmailSender({ transporter, from: sender, clientOrigin });
  api = createApp({ clientOrigin, isDatabaseReady, authConfig: { secret: randomBytes(32), expiresIn: 3600 }, sendConfirmation })
    .listen(0, '127.0.0.1');
  await once(api, 'listening');
  origin = 'http://127.0.0.1:' + api.address().port + '/api/public/events/';
}, { timeout: 120000 });

after(async () => {
  if (api) await new Promise((resolve) => api.close(resolve));
  if (inbox) await inbox.close();
  await disconnectDatabase();
  if (database) await database.stop();
});

function createEvent(slug) {
  return Event.create({
    slug, name: 'Design Expo', organizationId: owner.id, category: 'Workshop', date: '2090-01-12',
    startTime: '2090-01-12T10:00:00Z', endTime: '2090-01-12T12:00:00Z', timeZone: 'Asia/Kolkata',
    eventMode: 'offline', venue: 'Studio Hall', description: 'Workshops for designers.',
    organizerDetails: { name: 'Studio' }, contactInformation: { email: 'studio@example.test' },
    status: 'published', registrationsOpen: true, maxRegistrations: 2,
    ticketCategories: [{ id: 'general', name: 'General', quantity: 2 }],
  });
}

async function post(event, body) {
  const response = await fetch(origin + event.slug + '/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

async function waitForEmail(registrationId, status) {
  for (let attempt = 0; attempt < 80; attempt++) {
    const record = await Registration.findOne({ registrationId }).lean();
    if (record?.emailStatus === status) return record;
    await sleep(25);
  }
  assert.fail('Email status did not reach ' + status);
}

test('reads optional Mailtrap settings and requires encryption for the configured SMTP transport', () => {
  assert.equal(readEmailConfig({ SMTP_HOST: 'sandbox.smtp.mailtrap.io' }), null);
  assert.throws(() => readEmailConfig({ SMTP_USER: 'sandbox-user' }), EmailConfigurationError);
  const config = readEmailConfig({ SMTP_USER: 'sandbox-user', SMTP_PASS: 'sandbox-pass', EMAIL_FROM: sender });
  assert.equal(config.host, 'sandbox.smtp.mailtrap.io');
  assert.equal(config.port, 2525);
  assert.equal(createSmtpTransport(config).options.requireTLS, true);
  assert.equal(createSmtpTransport({ ...config, port: 465 }).options.secure, true);
});

test('escapes participant and event text and generates both plain text and HTML', () => {
  const registration = { registrationId: 'EF-' + randomUUID(), ticketCategoryName: 'Gold & Silver', participantName: '<Alexa>' };
  const event = { name: 'Design <Expo>\r\n', slug: 'design-expo', startTime: '2090-01-12T10:00:00Z', eventMode: 'online' };
  const message = registrationConfirmation({ registration, event, clientOrigin });
  assert.match(message.html, /Design &lt;Expo&gt;/);
  assert.match(message.html, /Hi &lt;Alexa&gt;,/);
  assert.match(message.html, /Gold &amp; Silver/);
  assert.doesNotMatch(message.subject, /[\r\n]/);
  assert.ok(message.text.includes(clientOrigin + '/event/design-expo/confirmation/' + registration.registrationId));
});

test('delivers one multipart SMTP message for concurrent registration replays and exposes a minimal receipt', async () => {
  const event = await createEvent('email-delivery');
  const body = { ticketCategoryId: 'general', participantEmail: 'visitor@example.test', answers: [], requestId: randomUUID() };
  const [first, second] = await Promise.all([post(event, body), post(event, body)]);
  assert.deepEqual([first.status, second.status].sort(), [200, 201]);
  assert.deepEqual(first.data, second.data);
  const { registrationId } = first.data.registration;
  await waitForEmail(registrationId, 'sent');

  const delivered = inbox.messages.filter(({ recipient }) => recipient === body.participantEmail);
  assert.equal(delivered.length, 1);
  assert.match(delivered[0].source, /Content-Type: multipart\/alternative/i);
  assert.match(delivered[0].source, /Subject: Registration confirmed for Design Expo/i);
  assert.ok(delivered[0].source.includes(registrationId));
  assert.equal((await Event.findById(event.id)).registeredCount, 1);

  const receiptUrl = origin + event.slug + '/confirmation/' + registrationId;
  const response = await fetch(receiptUrl);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual((await response.json()).confirmation, {
    registrationId,
    ticketCategoryName: 'General',
    emailStatus: 'sent',
    event: { name: 'Design Expo', slug: event.slug, startTime: '2090-01-12T10:00:00.000Z',
      timeZone: 'Asia/Kolkata', eventMode: 'offline', venue: 'Studio Hall', status: 'published' },
  });
  const other = await createEvent('another-email-event');
  assert.equal((await fetch(origin + other.slug + '/confirmation/' + registrationId)).status, 404);
  assert.equal((await fetch(origin + event.slug + '/confirmation/fake-id')).status, 404);
  await Event.updateOne({ _id: event.id }, { $set: { status: 'draft' } });
  assert.equal((await fetch(origin + event.slug)).status, 404);
  assert.equal((await fetch(receiptUrl)).status, 200);
});

test('tracks SMTP rejection while retaining the successful registration and both booked counts', async () => {
  const event = await createEvent('email-rejection');
  const result = await post(event, { ticketCategoryId: 'general', participantEmail: rejectedAddress, answers: [] });
  assert.equal(result.status, 201, JSON.stringify(result.data));
  const { registrationId } = result.data.registration;
  const registration = await waitForEmail(registrationId, 'failed');
  assert.equal(String(registration.eventId), event.id);
  assert.equal(inbox.messages.some(({ recipient }) => recipient === rejectedAddress), false);
  const updated = await Event.findById(event.id).lean();
  assert.equal(updated.registeredCount, 1);
  assert.equal(updated.ticketCategories[0].registeredCount, 1);
  const response = await fetch(origin + event.slug + '/confirmation/' + registrationId);
  assert.equal((await response.json()).confirmation.emailStatus, 'failed');
});
