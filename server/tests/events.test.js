const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { after, before, test } = require('node:test');
const { Types } = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const { createApp } = require('../src/app');
const { connectDatabase, disconnectDatabase, isDatabaseReady } = require('../src/config/database');
const Event = require('../src/models/event');
const Organization = require('../src/models/organization');
const Registration = require('../src/models/registration');
const { createTokenService } = require('../src/services/auth-token');

const authConfig = { secret: randomBytes(32), expiresIn: 3600 };
const tokens = createTokenService(authConfig);
let mongo;
let server;
let endpoint;
let organizationA;
let organizationB;

function eventDetails(name, fields = {}) {
  return {
    name,
    description: 'An in-person design workshop.',
    category: 'Workshop',
    date: '2027-01-12',
    startTime: '2027-01-12T03:30:00+05:30',
    endTime: '2027-01-12T05:30:00+05:30',
    timeZone: 'Asia/Kolkata',
    eventMode: 'offline',
    venue: 'Studio Hall',
    organizerDetails: { name: 'Studio Example', description: 'An independent studio.' },
    contactInformation: { email: 'EVENTS@example.test', phone: '+91 98765 43210' },
    logo: 'https://images.example.test/logo.png',
    ...fields,
  };
}

async function request(path = '', { method = 'GET', user = organizationA, body } = {}) {
  const response = await fetch(endpoint + path, {
    method,
    headers: {
      ...(user && { Authorization: `Bearer ${tokens.issue(user.id)}` }),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, headers: response.headers, data: response.status === 204 ? null : await response.json() };
}

async function create(details, user = organizationA) {
  const response = await request('', { method: 'POST', user, body: details });
  assert.equal(response.status, 201, JSON.stringify(response.data));
  assert.equal(response.headers.get('Location'), `/api/events/${response.data.event.id}`);
  return response.data.event;
}

before(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDatabase({ uri: mongo.getUri(), dbName: 'eventflow_events_test' });
  const accounts = ['first', 'second'].map((name) => ({
    name, email: `${name}@example.test`, phone: '+91 98765 43210',
    passwordHash: '$2b$12$' + 'a'.repeat(53),
  }));
  [organizationA, organizationB] = await Organization.create(accounts);
  server = createApp({ clientOrigin: 'http://localhost:5173', isDatabaseReady, authConfig }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  endpoint = `http://127.0.0.1:${server.address().port}/api/events`;
}, { timeout: 120000 });

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  try {
    await disconnectDatabase();
  } finally {
    if (mongo) await mongo.stop();
  }
});

test('requires authentication for every event operation', async () => {
  const path = '/' + new Types.ObjectId();
  for (const [method, url] of [['GET', ''], ['POST', ''], ['GET', path], ['PATCH', path], ['DELETE', path]]) {
    const response = await request(url, { method, user: null });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  }
});

test('creates draft events with a stable slug and reads only the organization’s own events', async () => {
  const owned = await create(eventDetails('Café Design 2027!'));
  const other = await create(eventDetails('Independent event'), organizationB);
  assert.equal(owned.organizationId, organizationA.id);
  assert.equal(owned.slug, 'cafe-design-2027');
  assert.equal(owned.status, 'draft');
  assert.equal(owned.registrationsOpen, false);
  assert.equal(owned.startTime, '2027-01-11T22:00:00.000Z');
  assert.equal(owned.contactInformation.email, 'events@example.test');
  const event = await request('/' + owned.id);
  assert.equal(event.status, 200);
  assert.deepEqual(event.data.event, owned);

  const ownList = await request(`?organizationId=${organizationB.id}`);
  assert.deepEqual(ownList.data.events.map(({ id }) => id), [owned.id]);
  const otherList = await request('', { user: organizationB });
  assert.deepEqual(otherList.data.events.map(({ id }) => id), [other.id]);
  assert.equal(ownList.data.events[0].landingPage, undefined);
  assert.equal((await request('/' + owned.id, { user: organizationB })).status, 404);
  assert.equal((await request('/' + owned.id, { method: 'PATCH', user: organizationB, body: { name: 'Intruder edit' } })).status, 404);
  assert.equal((await request('/' + owned.id, { method: 'DELETE', user: organizationB })).status, 404);
  assert.equal((await request('/' + owned.id)).data.event.name, owned.name);
});

test('creates unique slugs for simultaneous requests with the same title', async () => {
  const [one, two] = await Promise.all([
    create(eventDetails('Same event title')),
    create(eventDetails('Same event title'), organizationB),
  ]);
  const slugs = [one.slug, two.slug].sort();
  assert.equal(slugs[0], 'same-event-title');
  assert.match(slugs[1], /^same-event-title-[a-f\d]{12}$/);
});

test('patches nested contact details without replacing siblings and preserves the original slug', async () => {
  const original = await create(eventDetails('Original event name'));
  const path = '/' + original.id;
  const updated = await request(path, {
    method: 'PATCH',
    body: { name: 'Renamed event', organizerDetails: { description: 'A new description.' }, contactInformation: { phone: '' } },
  });
  assert.equal(updated.status, 200, JSON.stringify(updated.data));
  assert.equal(updated.data.event.name, 'Renamed event');
  assert.equal(updated.data.event.slug, original.slug);
  assert.equal(updated.data.event.organizerDetails.name, original.organizerDetails.name);
  assert.equal(updated.data.event.organizerDetails.description, 'A new description.');
  assert.equal(updated.data.event.contactInformation.email, original.contactInformation.email);
  assert.equal(updated.data.event.contactInformation.phone, '');

  const missingLink = await request(path, { method: 'PATCH', body: { eventMode: 'online' } });
  assert.equal(missingLink.status, 400);
  assert.ok(missingLink.data.errors.onlineMeetingUrl);
  const online = await request(path, {
    method: 'PATCH', body: { eventMode: 'online', onlineMeetingUrl: 'https://meet.example.test/workshop' },
  });
  assert.equal(online.status, 200, JSON.stringify(online.data));
  assert.equal(online.data.event.eventMode, 'online');
});

test('rejects invalid data and prevents changes to ownership, publishing and capacity fields', async () => {
  const invalidDetails = [
    [{ date: '2027-02-29' }, 'date'],
    [{ timeZone: 'No/Such_Zone' }, 'timeZone'],
    [{ date: '2027-01-11' }, 'date'],
    [{ startTime: '2027-01-12T03:30:00' }, 'startTime'],
    [{ endTime: '2027-01-12T03:00:00+05:30' }, 'endTime'],
    [{ venue: '' }, 'venue'],
    [{ eventMode: 'online', onlineMeetingUrl: 'https://user:pass@meet.example.test' }, 'onlineMeetingUrl'],
    [{ banner: 'https:images.example.test/banner.png' }, 'banner'],
  ];
  for (const [fields, errorField] of invalidDetails) {
    const response = await request('', { method: 'POST', body: eventDetails('Invalid event', fields) });
    assert.equal(response.status, 400);
    assert.ok(response.data.errors[errorField], JSON.stringify(response.data));
  }
  const owned = await create(eventDetails('Allowlisted edits'));
  for (const fields of [ { organizationId: organizationB.id }, { registrationsOpen: true }, { status: 'published' }, { registeredCount: 5 }, { slug: 'forced-slug' } ]) {
    assert.equal((await request('', { method: 'POST', body: eventDetails('Invalid field', fields) })).status, 400);
    assert.equal((await request('/' + owned.id, { method: 'PATCH', body: fields })).status, 400);
  }
  assert.equal((await request('/' + owned.id, { method: 'PATCH', body: {} })).status, 400);

  for (const method of ['GET', 'PATCH', 'DELETE']) {
    const options = { method, ...(method === 'PATCH' && { body: { name: 'Updated title' } }) };
    assert.equal((await request('/not-an-event-id', options)).status, 400);
    assert.equal((await request('/' + new Types.ObjectId(), options)).status, 404);
  }
});

test('keeps the date and time window valid under concurrent edits', async () => {
  const event = await create(eventDetails('Concurrent schedule edits'));
  const path = '/' + event.id;
  const [start, end] = await Promise.all([
    request(path, { method: 'PATCH', body: { startTime: '2027-01-12T05:00:00+05:30' } }),
    request(path, { method: 'PATCH', body: { endTime: '2027-01-12T04:00:00+05:30' } }),
  ]);
  assert.equal([start.status, end.status].filter((code) => code === 200).length, 1, JSON.stringify([start.data, end.data]));
  const rejected = start.status === 200 ? end : start;
  assert.ok([400, 409].includes(rejected.status));
  const afterUpdate = (await request(path)).data.event;
  assert.ok(new Date(afterUpdate.endTime) > new Date(afterUpdate.startTime));
});

test('deletes only unregistered drafts and keeps registration data intact', async () => {
  const draft = await create(eventDetails('Safe to delete'));
  const published = await create(eventDetails('Published event'));
  const cancelled = await create(eventDetails('Cancelled event'));
  const withCount = await create(eventDetails('Draft with registered count'));
  const withRecord = await create(eventDetails('Draft with registration record'));
  await Event.updateOne({ _id: published.id }, { $set: { status: 'published' } });
  await Event.updateOne({ _id: cancelled.id }, { $set: { status: 'cancelled' } });
  await Event.updateOne({ _id: withCount.id }, { $set: { registeredCount: 1 } });
  await Registration.create({
    eventId: withRecord.id, organizationId: organizationA.id, registrationId: 'EF-fixture',
    ticketCategoryId: 'general', ticketCategoryName: 'General', participantEmail: 'attendee@example.test',
  });

  for (const event of [published, cancelled, withCount, withRecord]) {
    assert.equal((await request('/' + event.id, { method: 'DELETE' })).status, 409);
    assert.equal((await request('/' + event.id)).status, 200);
  }
  assert.equal((await request('/' + cancelled.id, { method: 'PATCH', body: { name: 'No longer editable' } })).status, 409);
  assert.equal(await Registration.countDocuments({ eventId: withRecord.id }), 1);
  assert.equal((await request('/' + draft.id, { method: 'DELETE' })).status, 204);
  assert.equal((await request('/' + draft.id)).status, 404);
});

const landingTypes = ['hero', 'about', 'schedule', 'speakers', 'sponsors', 'venue', 'faq', 'contact'];

function landingSection(type, overrides = {}) {
  return {
    id: `${type}-section`,
    type,
    heading: type,
    description: 'Plain text about this section.',
    image: '',
    items: [{ id: `${type}-item`, title: `${type} item`, description: 'Item description.' }],
    ...overrides,
  };
}

function saveSections(event, sections, user) {
  return request(`/${event.id}/landing-page`, {
    method: 'PATCH', user, body: { revision: event.revision, sections },
  });
}

test('saves all eight section types and persists edits, ordering and removals independently of the theme', async () => {
  const event = await create(eventDetails('Editable landing sections'));
  await Event.updateOne({ _id: event.id }, { $set: { 'landingPage.theme.accent': '#321abc', 'landingPage.heading': 'Existing heading' } });

  const sections = landingTypes.map((type) => landingSection(type));
  const first = await saveSections(event, sections);
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal(first.data.event.revision, event.revision + 1);
  assert.deepEqual(first.data.event.landingPage.sections, sections);
  assert.equal(first.data.event.landingPage.theme.accent, '#321abc');
  assert.equal(first.data.event.landingPage.heading, 'Existing heading');

  const edited = [sections[2], { ...sections[0], heading: 'New headline', image: 'https://images.example.test/banner.png' },
    ...sections.slice(1).filter((section) => !['schedule', 'sponsors'].includes(section.type))];
  edited[0] = { ...edited[0], items: [] };
  const second = await saveSections(first.data.event, edited);
  assert.equal(second.status, 200, JSON.stringify(second.data));
  const reread = (await request('/' + event.id)).data.event;
  assert.deepEqual(reread.landingPage.sections, edited);
  assert.equal(reread.landingPage.theme.accent, '#321abc');

  const cleared = await saveSections(reread, []);
  assert.equal(cleared.status, 200);
  assert.deepEqual(cleared.data.event.landingPage.sections, []);
});

test('rejects inaccessible events, unknown types, duplicate IDs and unsafe media', async () => {
  const event = await create(eventDetails('Protected landing configuration'));
  const sections = [landingSection('hero')];
  assert.equal((await saveSections(event, sections, null)).status, 401);
  assert.equal((await saveSections(event, sections, organizationB)).status, 404);
  assert.equal((await saveSections({ ...event, id: 'bad-id' }, sections)).status, 400);
  const invalid = [
    [[landingSection('unsupported')], 'sections.0.type'],
    [[landingSection('hero'), landingSection('hero')], 'sections'],
    [[landingSection('hero', { heading: ' ' })], 'sections.0.heading'],
    [[landingSection('hero', { image: 'javascript:alert(1)' })], 'sections.0.image'],
    [[landingSection('faq', { items: [{ id: 'duplicate', title: 'One' }, { id: 'duplicate', title: 'Two' }] })], 'sections.0.items'],
  ];
  for (const [configuration, field] of invalid) {
    const response = await saveSections(event, configuration);
    assert.equal(response.status, 400, JSON.stringify(response.data));
    assert.ok(response.data.errors[field], JSON.stringify(response.data));
  }
  const htmlField = await saveSections(event, [landingSection('hero', { html: '<script>alert(1)</script>' })]);
  assert.equal(htmlField.status, 400);
  await Event.updateOne({ _id: event.id }, { $set: { status: 'cancelled' } });
  assert.equal((await saveSections(event, sections)).status, 409);
});

test('requires the current revision and preserves the winner of simultaneous section saves', async () => {
  const event = await create(eventDetails('Concurrent landing sections'));
  const [one, two] = await Promise.all([
    saveSections(event, [landingSection('hero')]),
    saveSections(event, [landingSection('about')]),
  ]);
  assert.deepEqual([one.status, two.status].sort(), [200, 409]);
  assert.equal((await saveSections(event, [landingSection('faq')])).status, 409);
  const winner = one.status === 200 ? one : two;
  const reread = (await request('/' + event.id)).data.event;
  assert.deepEqual(reread.landingPage.sections, winner.data.event.landingPage.sections);
});

test('accepts long structured pages above the ordinary request size limit', async () => {
  const event = await create(eventDetails('Long landing configuration'));
  const sections = Array.from({ length: 24 }, (_, index) => landingSection('about', {
    id: 'section-' + index,
    description: 'a'.repeat(5000),
  }));
  assert.ok(Buffer.byteLength(JSON.stringify(sections)) > 100 * 1024);
  const result = await saveSections(event, sections);
  assert.equal(result.status, 200, JSON.stringify(result.data));
  assert.equal(result.data.event.landingPage.sections.length, 24);
});

test('saves landing appearance and sections together and preserves other settings on a partial update', async () => {
  const event = await create(eventDetails('Landing theme and content'));
  await Event.collection.updateOne({ _id: new Types.ObjectId(event.id) }, {
    $unset: { 'landingPage.theme.text': '' },
  });

  const update = (revision, settings) => request('/' + event.id + '/landing-page', {
    method: 'PATCH', body: { revision, ...settings },
  });
  const hero = landingSection('hero');
  const theme = { accent: '#0d6461', background: '#eff9f7', text: '#122d2a', font: 'serif' };
  const first = await update(event.revision, {
    theme: { ...theme, accent: '#0D6461' },
    heading: '  Meet the community  ',
    description: 'A day of workshops.',
    highlights: ['  Three tracks ', 'Live demos'],
    banner: ' https://example.test/landing.png ',
    sections: [hero],
  });
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal(first.data.event.revision, event.revision + 1);
  assert.equal((await update(event.revision, { theme: { font: 'mono' } })).status, 409);

  const second = await update(first.data.event.revision, { theme: { font: 'mono' }, highlights: [] });
  assert.equal(second.status, 200, JSON.stringify(second.data));
  const { landingPage } = (await request('/' + event.id)).data.event;
  assert.deepEqual(landingPage.theme, { ...theme, font: 'mono' });
  assert.equal(landingPage.heading, 'Meet the community');
  assert.equal(landingPage.description, 'A day of workshops.');
  assert.deepEqual(landingPage.highlights, []);
  assert.deepEqual(landingPage.sections, [hero]);
  assert.equal(landingPage.banner, 'https://example.test/landing.png');

  const removed = await update(second.data.event.revision, { banner: '' });
  assert.equal(removed.status, 200, JSON.stringify(removed.data));
  assert.equal(removed.data.event.landingPage.banner, '');
  assert.deepEqual(removed.data.event.landingPage.sections, [hero]);
});

test('rejects invalid landing appearance and empty updates without changing the revision', async () => {
  const event = await create(eventDetails('Invalid landing appearance'));
  const invalid = [
    [{ theme: { accent: '#123' } }, 'theme.accent'],
    [{ theme: { background: 'url(https://example.test/)' } }, 'theme.background'],
    [{ theme: { text: 'black' } }, 'theme.text'],
    [{ theme: { font: 'unsupported' } }, 'theme.font'],
    [{ theme: {} }, 'theme'],
    [{ highlights: [' '] }, 'highlights.0'],
    [{ highlights: Array(13).fill('Highlight') }, 'highlights'],
    [{ heading: 'x'.repeat(151) }, 'heading'],
    [{ banner: 'http://example.test/image.png' }, 'banner'],
    [{ banner: 'https://user:password@example.test/image.png' }, 'banner'],
  ];
  for (const [settings, field] of invalid) {
    const result = await request('/' + event.id + '/landing-page', {
      method: 'PATCH', body: { revision: event.revision, ...settings },
    });
    assert.equal(result.status, 400, JSON.stringify(result.data));
    assert.ok(result.data.errors[field], JSON.stringify(result.data));
  }
  const empty = await request('/' + event.id + '/landing-page', {
    method: 'PATCH', body: { revision: event.revision },
  });
  assert.equal(empty.status, 400);
  assert.equal((await request('/' + event.id)).data.event.revision, event.revision);
});

const registrationFields = [
  { id: 'name', label: 'Full name', type: 'text', required: true, placeholder: 'Your name', options: [] },
  { id: 'bio', label: 'Biography', type: 'textarea', required: false, placeholder: '', options: [] },
  { id: 'other-email', label: 'Work email', type: 'email', required: false, placeholder: '', options: [] },
  { id: 'phone', label: 'Phone', type: 'phone', required: false, placeholder: '', options: [] },
  { id: 'experience', label: 'Experience', type: 'number', required: false, placeholder: '', options: [] },
  { id: 'track', label: 'Track', type: 'dropdown', required: false, placeholder: '', options: ['Web', 'Design'] },
  { id: 'meal', label: 'Meal', type: 'radio', required: false, placeholder: '', options: ['Vegetarian', 'Standard'] },
  { id: 'sessions', label: 'Sessions', type: 'checkbox', required: true, placeholder: '', options: ['Talk', 'Workshop'] },
  { id: 'arrival', label: 'Arrival date', type: 'date', required: false, placeholder: '', options: [] },
];

function editRegistrationForm(event, formFields, user) {
  return request('/' + event.id + '/registration-form', { method: 'PATCH', user, body: { revision: event.revision, formFields } });
}

function testRegistrationForm(event, submission, user) {
  return request('/' + event.id + '/registration-form/preview', { method: 'POST', user, body: submission });
}

test('saves all registration field types, stable IDs, required flags, options and removals', async () => {
  const event = await create(eventDetails('Registration form configuration'));
  const saved = await editRegistrationForm(event, registrationFields);
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal(saved.data.event.revision, event.revision + 1);
  assert.deepEqual(saved.data.event.formFields, registrationFields);

  const fields = registrationFields.slice(1).map((field) => field.id === 'track'
    ? { ...field, label: 'Preferred track', required: true, options: ['Web', 'Mobile'], placeholder: 'Select a track' }
    : field);
  const updated = await editRegistrationForm(saved.data.event, fields);
  assert.equal(updated.status, 200, JSON.stringify(updated.data));
  assert.deepEqual((await request('/' + event.id)).data.event.formFields, fields);
  assert.deepEqual(updated.data.event.landingPage, event.landingPage);
  assert.equal((await editRegistrationForm(event, [])).status, 409);
  assert.equal((await editRegistrationForm(updated.data.event, [])).status, 200);
  assert.deepEqual((await request('/' + event.id)).data.event.formFields, []);
});

test('rejects invalid form configurations, unauthorized access and cancelled-event edits', async () => {
  const event = await create(eventDetails('Protected registration configuration'));
  const submission = { participantEmail: 'participant@example.test', answers: [] };
  for (const [user, status] of [[null, 401], [organizationB, 404]]) {
    assert.equal((await editRegistrationForm(event, registrationFields, user)).status, status);
    assert.equal((await testRegistrationForm(event, submission, user)).status, status);
  }
  const invalid = [
    [[{ ...registrationFields[0], label: '  ' }], 'formFields.0.label'],
    [[{ ...registrationFields[0], type: 'file' }], 'formFields.0.type'],
    [[{ ...registrationFields[0], options: ['Unexpected'] }], 'formFields.0.options'],
    [[{ ...registrationFields[5], options: [] }], 'formFields.0.options'],
    [[{ ...registrationFields[5], options: ['Web', ' web '] }], 'formFields.0.options'],
    [[registrationFields[0], registrationFields[0]], 'formFields'],
  ];
  for (const [fields, key] of invalid) {
    const result = await editRegistrationForm(event, fields);
    assert.equal(result.status, 400, JSON.stringify(result.data));
    assert.ok(result.data.errors[key], JSON.stringify(result.data));
  }
  assert.equal((await request('/' + event.id)).data.event.revision, event.revision);
  await Event.updateOne({ _id: event.id }, { $set: { status: 'cancelled' } });
  assert.equal((await editRegistrationForm(event, registrationFields)).status, 409);
});

test('validates preview answers from the saved form or a draft, without storing submissions', async () => {
  const event = await create(eventDetails('Registration answers preview'));
  const makeAnswers = (values) => Object.entries(values).map(([fieldId, value]) => ({ fieldId, value }));
  const valid = {
    participantEmail: '  Participant@Example.test  ',
    answers: makeAnswers({
      name: 'Alex', bio: 'A curious participant.', 'other-email': 'alex@example.com', phone: '+91 98765 43210',
      experience: 0, track: 'Design', meal: 'Vegetarian', sessions: ['Talk', 'Workshop'], arrival: '2028-02-29',
    }),
  };
  assert.equal((await testRegistrationForm(event, { ...valid, formFields: registrationFields })).status, 204);
  assert.deepEqual((await request('/' + event.id)).data.event.formFields, []);
  assert.equal((await editRegistrationForm(event, registrationFields)).status, 200);
  assert.equal((await testRegistrationForm(event, valid)).status, 204);

  const invalid = await testRegistrationForm(event, {
    participantEmail: 'missing-domain',
    answers: makeAnswers({
      name: '  ', bio: 'x'.repeat(5001), 'other-email': 'not-an-email', phone: '12', experience: '0',
      track: 'Unavailable', meal: false, sessions: ['Talk', 'Talk'], arrival: '2027-02-29', unknown: 'extra',
    }),
  });
  assert.equal(invalid.status, 400, JSON.stringify(invalid.data));
  assert.deepEqual(Object.keys(invalid.data.errors).sort(),
    ['participantEmail', 'answers', ...registrationFields.map(({ id }) => 'answer.' + id)].sort());
  const missing = await testRegistrationForm(event, { answers: [{ fieldId: 'sessions', value: [] }] });
  assert.deepEqual(Object.keys(missing.data.errors).sort(), ['answer.name', 'answer.sessions', 'participantEmail']);
  const duplicate = await testRegistrationForm(event, { ...valid, answers: [...valid.answers, valid.answers[0]] });
  assert.equal(duplicate.status, 400);
  assert.ok(duplicate.data.errors.answers);
  const invalidChoice = await testRegistrationForm(event, {
    ...valid, answers: makeAnswers({ name: 'Alex', sessions: ['Unavailable'] }),
  });
  assert.ok(invalidChoice.data.errors['answer.sessions']);
  assert.equal(await Registration.countDocuments({ eventId: event.id }), 0);
  assert.equal((await Event.findById(event.id)).registeredCount, 0);
});

const ticketSettings = {
  maxRegistrations: 8,
  registrationStartDate: '2035-01-02T10:00:00+05:30',
  registrationEndDate: '2035-01-03T18:00:00+05:30',
  ticketCategories: [
    { id: 'general', name: 'General', quantity: 6 },
    { id: 'student', name: 'Student Pass', quantity: 5 },
  ],
};

function editTickets(event, settings = ticketSettings, user) {
  return request('/' + event.id + '/tickets', { method: 'PATCH', user, body: { revision: event.revision, ...settings } });
}

test('saves multiple ticket categories and date windows with a shared event limit', async () => {
  const event = await create(eventDetails('Ticket capacity configuration'));
  const saved = await editTickets(event);
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal(saved.data.event.revision, event.revision + 1);
  const reread = (await request('/' + event.id)).data.event;
  assert.deepEqual(reread.ticketCategories, ticketSettings.ticketCategories.map((ticket) => ({ ...ticket, registeredCount: 0 })));
  assert.equal(reread.registrationStartDate, '2035-01-02T04:30:00.000Z');
  assert.equal(reread.registrationEndDate, '2035-01-03T12:30:00.000Z');
  assert.deepEqual(reread.ticketAvailability, {
    status: 'draft',
    remainingSeats: 8,
    categories: [{ id: 'general', remainingSeats: 6 }, { id: 'student', remainingSeats: 5 }],
  });
  assert.equal(reread.registrationsOpen, false);
  assert.equal((await editTickets(event)).status, 409);

  const cleared = await editTickets(reread, { ...ticketSettings, registrationStartDate: null, registrationEndDate: null,
    ticketCategories: ticketSettings.ticketCategories.slice(1) });
  assert.equal(cleared.status, 200, JSON.stringify(cleared.data));
  assert.equal(cleared.data.event.registrationStartDate, null);
  assert.equal(cleared.data.event.registrationEndDate, null);
  assert.equal(cleared.data.event.ticketAvailability.remainingSeats, 5);
});

test('rejects invalid ticket settings, unauthorized writes and cancelled-event edits', async () => {
  const event = await create(eventDetails('Protected ticket settings'));
  assert.equal((await editTickets(event, ticketSettings, null)).status, 401);
  assert.equal((await editTickets(event, ticketSettings, organizationB)).status, 404);
  const general = ticketSettings.ticketCategories[0];
  for (const [patch, key] of [
    [{ maxRegistrations: 0 }, 'maxRegistrations'],
    [{ maxRegistrations: 2.5 }, 'maxRegistrations'],
    [{ ticketCategories: [{ ...general, name: ' ' }] }, 'ticketCategories.0.name'],
    [{ ticketCategories: [{ ...general, quantity: '3' }] }, 'ticketCategories.0.quantity'],
    [{ ticketCategories: [{ ...general, quantity: -1 }] }, 'ticketCategories.0.quantity'],
    [{ ticketCategories: [general, general] }, 'ticketCategories'],
    [{ registrationStartDate: '2035-01-02T10:00:00' }, 'registrationStartDate'],
    [{ registrationEndDate: '2035-02-29T15:00:00Z' }, 'registrationEndDate'],
    [{ registrationEndDate: '2035-01-02T04:30:00Z' }, 'registrationEndDate'],
  ]) {
    const result = await editTickets(event, { ...ticketSettings, ...patch });
    assert.equal(result.status, 400, JSON.stringify(result.data));
    assert.ok(result.data.errors[key], JSON.stringify(result.data));
  }
  assert.equal((await editTickets(event, { ...ticketSettings, registeredCount: 1 })).status, 400);
  assert.equal((await editTickets(event, { ...ticketSettings, ticketCategories: [{ ...general, registeredCount: 1 }] })).status, 400);
  assert.equal((await request('/' + event.id)).data.event.revision, event.revision);
  await Event.updateOne({ _id: event.id }, { $set: { status: 'cancelled' } });
  assert.equal((await editTickets(event)).status, 409);
});

test('protects saved counters and legacy registration records when editing capacity', async () => {
  const event = await create(eventDetails('Ticket bookings and capacity'));
  const result = await editTickets(event);
  assert.equal(result.status, 200, JSON.stringify(result.data));
  const saved = result.data.event;
  await Event.updateOne({ _id: event.id, 'ticketCategories.id': 'general' }, {
    $inc: { registeredCount: 2, 'ticketCategories.$.registeredCount': 2 },
  });
  await Registration.create([1, 2].map((index) => ({
    registrationId: 'legacy-ticket-' + index,
    eventId: event.id,
    organizationId: organizationA.id,
    ticketCategoryId: 'student',
    ticketCategoryName: 'Student Pass',
    participantEmail: 'student' + index + '@example.test',
  })));

  const removal = await editTickets(saved, { ...ticketSettings, ticketCategories: [] });
  assert.equal(removal.status, 409);
  assert.ok(removal.data.errors.ticketCategories);

  const [general, student] = ticketSettings.ticketCategories;
  const tooLow = await editTickets(saved, { ...ticketSettings, maxRegistrations: 3,
    ticketCategories: [{ ...general, quantity: 1 }, { ...student, quantity: 1 }] });
  assert.equal(tooLow.status, 409);
  assert.deepEqual(Object.keys(tooLow.data.errors).sort(), [
    'maxRegistrations', 'ticketCategories.0.quantity', 'ticketCategories.1.quantity',
  ]);
  assert.equal((await request('/' + event.id)).data.event.revision, saved.revision);
  const safe = await editTickets(saved, { ...ticketSettings, maxRegistrations: 4,
    ticketCategories: [{ ...general, quantity: 2 }, { ...student, name: 'Students', quantity: 2 }] });
  assert.equal(safe.status, 200, JSON.stringify(safe.data));
  assert.equal(safe.data.event.registeredCount, 4);
  assert.deepEqual(safe.data.event.ticketCategories.map(({ registeredCount }) => registeredCount), [2, 2]);
  assert.equal(safe.data.event.ticketAvailability.remainingSeats, 0);
  assert.equal(await Registration.countDocuments({ eventId: event.id, ticketCategoryName: 'Student Pass' }), 2);
});

test('rejects a ticket edit if a booking changes the counter while the edit is in progress', async (context) => {
  const event = await create(eventDetails('Concurrent ticket settings'));
  const result = await editTickets(event);
  assert.equal(result.status, 200, JSON.stringify(result.data));
  const saved = result.data.event;
  const aggregate = Registration.aggregate.bind(Registration);
  context.mock.method(Registration, 'aggregate', async (pipeline) => {
    const rows = await aggregate(pipeline);
    await Event.updateOne({ _id: event.id, 'ticketCategories.id': 'general' }, {
      $inc: { registeredCount: 1, 'ticketCategories.$.registeredCount': 1 },
    });
    return rows;
  });
  assert.equal((await editTickets(saved, { ...ticketSettings, maxRegistrations: 1 })).status, 409);
  const latest = (await request('/' + event.id)).data.event;
  assert.equal(latest.maxRegistrations, 8);
  assert.equal(latest.registeredCount, 1);
  assert.equal(latest.ticketCategories[0].registeredCount, 1);
});

function publication(event, action, user) {
  return request('/' + event.id + '/' + action, { method: 'POST', user, body: { revision: event.revision } });
}

async function publicEvent(slug) {
  const response = await fetch(new URL('/api/public/events/' + encodeURIComponent(slug), endpoint));
  return { status: response.status, data: await response.json(), headers: response.headers };
}

test('publishes a ready event, serves a limited anonymous payload, closes registration, and unpublishes', async () => {
  const event = await create(eventDetails('Public Engineering Forum', {
    eventMode: 'online', onlineMeetingUrl: 'https://meet.example.test/private-room', venue: '',
    date: '2090-02-02', startTime: '2090-02-02T10:00:00+05:30', endTime: '2090-02-02T12:00:00+05:30',
  }));
  const hidden = await publicEvent(event.slug);
  assert.equal(hidden.status, 404);
  assert.equal(hidden.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(hidden.data, (await publicEvent('does-not-exist')).data);

  const notReady = await publication(event, 'publish');
  assert.equal(notReady.status, 400);
  assert.ok(notReady.data.errors.ticketCategories);
  const tickets = await editTickets(event, { ...ticketSettings, maxRegistrations: 3, registrationStartDate: null, registrationEndDate: null });
  assert.equal(tickets.status, 200, JSON.stringify(tickets.data));
  const form = await editRegistrationForm(tickets.data.event, registrationFields.slice(0, 1));
  assert.equal(form.status, 200, JSON.stringify(form.data));
  const layout = await request('/' + event.id + '/landing-page', {
    method: 'PATCH', body: { revision: form.data.event.revision, heading: 'Meet the engineers',
      theme: { accent: '#3942c0' }, highlights: ['Live workshops'], banner: 'https://example.test/engineers.png' },
  });
  assert.equal(layout.status, 200, JSON.stringify(layout.data));

  const stale = await publication(event, 'publish');
  assert.equal(stale.status, 409);
  const published = await publication(layout.data.event, 'publish');
  assert.equal(published.status, 200, JSON.stringify(published.data));
  assert.equal(published.data.event.status, 'published');
  assert.equal(published.data.event.slug, event.slug);

  const visible = await publicEvent(event.slug);
  assert.equal(visible.status, 200);
  assert.equal(visible.headers.get('Cache-Control'), 'no-store');
  const details = visible.data.event;
  assert.equal(details.name, event.name);
  assert.equal(details.landingPage.heading, 'Meet the engineers');
  assert.equal(details.landingPage.theme.accent, '#3942c0');
  assert.deepEqual(details.landingPage.highlights, ['Live workshops']);
  assert.equal(details.landingPage.banner, 'https://example.test/engineers.png');
  assert.deepEqual(details.formFields, registrationFields.slice(0, 1));
  assert.deepEqual(details.registration, {
    status: 'open',
    remainingSeats: 3,
    opensAt: null,
    closesAt: null,
    categories: [
      { id: 'general', name: 'General', remainingSeats: 3 },
      { id: 'student', name: 'Student Pass', remainingSeats: 3 },
    ],
  });
  for (const field of [
    'id', '_id', '__v', 'revision', 'organizationId', 'maxRegistrations', 'registeredCount',
    'ticketCategories', 'onlineMeetingUrl', 'contactInformation', 'venue', 'organizerDetails',
  ]) assert.equal(Object.hasOwn(details, field), false, field);

  const closed = await publication(published.data.event, 'close-registrations');
  assert.equal(closed.status, 200);
  assert.equal(closed.data.event.status, 'published');
  assert.equal((await publicEvent(event.slug)).data.event.registration.status, 'closed');
  const repeated = await publication(closed.data.event, 'publish');
  assert.equal(repeated.data.event.registrationsOpen, false);
  assert.equal(repeated.data.event.revision, closed.data.event.revision);
  const unavailable = await publication(closed.data.event, 'unpublish');
  assert.equal(unavailable.status, 200);
  assert.equal(unavailable.data.event.status, 'draft');
  assert.equal(unavailable.data.event.registrationsOpen, false);
  assert.equal((await publicEvent(event.slug)).status, 404);
});

test('protects publication actions and keeps cancelled events off the public route', async () => {
  const event = await create(eventDetails('Publication permissions'));
  for (const action of ['publish', 'unpublish', 'close-registrations']) {
    assert.equal((await publication(event, action, null)).status, 401);
    assert.equal((await publication(event, action, organizationB)).status, 404);
  }
  assert.equal((await publication(event, 'close-registrations')).status, 409);
  assert.equal((await publicEvent('BAD SLUG')).status, 404);

  await Event.updateOne({ _id: event.id }, { $set: { status: 'cancelled', registrationsOpen: true } });
  for (const action of ['publish', 'unpublish', 'close-registrations']) {
    assert.equal((await publication(event, action)).status, 409);
  }
  assert.equal((await publicEvent(event.slug)).status, 404);
});

test('returns configured contact details and respects scheduled, sold-out and expired public registration', async () => {
  const event = await create(eventDetails('Contact and public availability', {
    date: '2090-02-02', startTime: '2090-02-02T10:00:00+05:30', endTime: '2090-02-02T12:00:00+05:30',
  }));
  const tickets = await editTickets(event, { ...ticketSettings, maxRegistrations: 2,
    registrationStartDate: '9998-01-02T10:00:00Z', registrationEndDate: '9998-01-03T10:00:00Z',
  });
  assert.equal(tickets.status, 200, JSON.stringify(tickets.data));
  const layout = await saveSections(tickets.data.event, [landingSection('contact')]);
  assert.equal(layout.status, 200, JSON.stringify(layout.data));
  const published = await publication(layout.data.event, 'publish');
  assert.equal(published.status, 200, JSON.stringify(published.data));

  const scheduled = (await publicEvent(event.slug)).data.event;
  assert.equal(scheduled.registration.status, 'scheduled');
  assert.equal(scheduled.contactInformation.email, 'events@example.test');
  assert.equal(scheduled.venue, event.venue);

  await Event.updateOne({ _id: event.id, 'ticketCategories.id': 'general' }, {
    $set: { registrationStartDate: null },
    $inc: { registeredCount: 2, 'ticketCategories.$.registeredCount': 2 },
  });
  const soldOut = (await publicEvent(event.slug)).data.event;
  assert.equal(soldOut.registration.status, 'sold-out');
  assert.equal(soldOut.registration.remainingSeats, 0);
  assert.ok(soldOut.registration.categories.every(({ remainingSeats }) => remainingSeats === 0));
  await Event.updateOne({ _id: event.id }, { $set: { registrationEndDate: new Date('2000-01-01T00:00:00Z') } });
  assert.equal((await publicEvent(event.slug)).data.event.registration.status, 'ended');
});

test('the event overview counts only the owner’s saved records and respects the shared capacity', async () => {
  const event = await create(eventDetails('Event overview statistics'));
  const saved = await editTickets(event, {
    ...ticketSettings, maxRegistrations: 5, registrationStartDate: null, registrationEndDate: null,
    ticketCategories: [
      { id: 'general', name: 'General admission', quantity: 4 },
      { id: 'student', name: 'Students', quantity: 4 },
    ],
  });
  assert.equal(saved.status, 200);
  const overview = '/' + event.id + '/management';
  const empty = await request(overview);
  assert.equal(empty.data.stats.totalRegistrations, 0);
  assert.equal(empty.data.stats.remainingSeats, 5);
  assert.equal(empty.data.stats.canDelete, true);

  for (const [index, [category, name, organization]] of [
    ['general', 'Old General label', organizationA],
    ['general', 'Old General label', organizationA],
    ['student', 'Students', organizationA],
    ['legacy', 'Early access', organizationA],
    ['general', 'Wrong organization', organizationB],
  ].entries()) {
    await Registration.create({
      eventId: event.id, organizationId: organization.id, registrationId: 'EF-' + randomUUID(),
      ticketCategoryId: category, ticketCategoryName: name, participantEmail: 'guest' + index + '@example.test',
    });
  }

  assert.equal((await request(overview, { user: null })).status, 401);
  assert.equal((await request(overview, { user: organizationB })).status, 404);
  const result = await request(overview);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
  assert.equal(result.data.event.revision, saved.data.event.revision);
  assert.equal(result.data.event.name, event.name);
  assert.equal(Object.hasOwn(result.data.event, 'contactInformation'), false);
  assert.deepEqual(result.data.stats, {
    totalRegistrations: 4, remainingSeats: 1, registrationStatus: 'draft', canDelete: false,
    categories: [
      { id: 'general', name: 'General admission', quantity: 4, registrations: 2, remainingSeats: 1, archived: false },
      { id: 'student', name: 'Students', quantity: 4, registrations: 1, remainingSeats: 1, archived: false },
      { id: 'legacy', name: 'Early access', quantity: null, registrations: 1, remainingSeats: 0, archived: true },
    ],
  });
  assert.equal((await Event.findById(event.id)).registeredCount, 0);
});

test('cancelling a published event hides it and preserves its bookings and receipt', async () => {
  const event = await create(eventDetails('Cancellation preserves records', {
    date: '2090-03-02', startTime: '2090-03-02T10:00:00+05:30', endTime: '2090-03-02T12:00:00+05:30',
  }));
  const tickets = await editTickets(event, { ...ticketSettings, registrationStartDate: null, registrationEndDate: null });
  const published = await publication(tickets.data.event, 'publish');
  assert.equal(published.status, 200, JSON.stringify(published.data));
  assert.equal((await publicEvent(event.slug)).status, 200);

  const registrationId = 'EF-' + randomUUID();
  await Registration.create({ eventId: event.id, organizationId: organizationA.id, registrationId,
    ticketCategoryId: 'general', ticketCategoryName: 'General', participantEmail: 'cancel-example@example.test' });
  await Event.updateOne({ _id: event.id, 'ticketCategories.id': 'general' }, {
    $inc: { registeredCount: 1, 'ticketCategories.$.registeredCount': 1, __v: 1 },
  });

  const latest = (await request('/' + event.id + '/management')).data.event;
  assert.equal((await publication(latest, 'cancel', null)).status, 401);
  assert.equal((await publication(latest, 'cancel', organizationB)).status, 404);
  assert.equal((await publication(published.data.event, 'cancel')).status, 409);
  const cancelled = await publication(latest, 'cancel');
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.data.event.status, 'cancelled');
  assert.equal(cancelled.data.event.registrationsOpen, false);
  assert.equal(cancelled.data.event.registeredCount, 1);
  assert.equal((await publicEvent(event.slug)).status, 404);
  assert.equal((await publication(cancelled.data.event, 'publish')).status, 409);
  assert.equal((await request('/' + event.id, { method: 'DELETE', body: { revision: cancelled.data.event.revision } })).status, 409);
  const receipt = await fetch(new URL('/api/public/events/' + event.slug + '/confirmation/' + registrationId, endpoint));
  assert.equal(receipt.status, 200);
  assert.equal((await receipt.json()).confirmation.event.status, 'cancelled');
  assert.equal((await request('/' + event.id + '/management')).data.stats.totalRegistrations, 1);
});

test('an outdated draft deletion preserves a newer edit and a delete racing publication has one winner', async () => {
  const event = await create(eventDetails('Revision checked draft deletion'));
  const tickets = await editTickets(event);
  const latest = tickets.data.event;
  const remove = (revision) => request('/' + event.id, { method: 'DELETE', body: { revision } });
  assert.equal((await remove(event.revision)).status, 409);
  assert.equal((await request('/' + event.id)).status, 200);
  assert.equal((await request('/' + event.id, {
    method: 'DELETE', body: { revision: latest.revision }, user: organizationB,
  })).status, 404);

  const [deletion, publicationResult] = await Promise.all([remove(latest.revision), publication(latest, 'publish')]);
  assert.equal(Number(deletion.status === 204) + Number(publicationResult.status === 200), 1);
  const reread = await request('/' + event.id);
  if (deletion.status === 204) {
    assert.ok([404, 409].includes(publicationResult.status));
    assert.equal(reread.status, 404);
  } else {
    assert.equal(deletion.status, 409);
    assert.equal(reread.data.event.status, 'published');
  }
});
