const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Types } = require('mongoose');
const Organization = require('../src/models/organization');
const Event = require('../src/models/event');
const Registration = require('../src/models/registration');

function organization(overrides = {}) {
  return new Organization({
    name: 'Example Studio',
    email: '  OWNER@example.test  ',
    phone: '+91 98765 43210',
    passwordHash: '$2b$12$' + 'x'.repeat(53),
    ...overrides,
  });
}

function event(overrides = {}) {
  return new Event({
    organizationId: new Types.ObjectId(),
    name: 'Design Workshop',
    description: 'A hands-on session.',
    slug: 'design-workshop',
    category: 'Workshop',
    date: '2027-01-12',
    timeZone: 'Asia/Kolkata',
    startTime: new Date('2027-01-12T12:00:00Z'),
    endTime: new Date('2027-01-12T14:00:00Z'),
    eventMode: 'offline',
    venue: 'Main hall',
    organizerDetails: { name: 'Example Studio' },
    contactInformation: { email: 'events@example.test' },
    ticketCategories: [{ name: 'General', quantity: 12 }],
    ...overrides,
  });
}

function pathError(path) {
  return (error) => Boolean(error.errors?.[path]);
}

test('normalizes organization email and excludes password hashes from serialization', async () => {
  const doc = organization();
  await doc.validate();
  assert.equal(doc.email, 'owner@example.test');
  assert.equal(doc.isActive, true);
  assert.equal(Organization.schema.path('passwordHash').options.select, false);
  assert.equal(doc.toJSON().passwordHash, undefined);
  assert.equal(doc.toObject().passwordHash, undefined);
  await assert.rejects(organization({ passwordHash: 'plaintext' }).validate(), pathError('passwordHash'));
  await assert.rejects(organization({ phone: '.........' }).validate(), pathError('phone'));
});

test('starts events as drafts and gives embedded records stable IDs', async () => {
  const doc = event({
    landingPage: { sections: [{ type: 'about', heading: 'About this workshop' }] },
    formFields: [{ label: 'Email address', type: 'email', required: true }],
  });
  await doc.validate();
  assert.equal(doc.status, 'draft');
  assert.equal(doc.registrationsOpen, false);
  const initialIds = [doc.formFields[0].id, doc.ticketCategories[0].id, doc.landingPage.sections[0].id];
  assert.equal(new Set(initialIds).size, 3);
  assert.ok(initialIds.every(Boolean));
  await doc.validate();
  assert.deepEqual([doc.formFields[0].id, doc.ticketCategories[0].id, doc.landingPage.sections[0].id], initialIds);
});

test('validates event timing, venue, form choices, and capacity', async () => {
  await assert.rejects(event({ date: '2027-02-29' }).validate(), pathError('date'));
  await assert.rejects(event({ endTime: '2027-01-12T11:00:00Z' }).validate(), pathError('endTime'));
  await assert.rejects(event({ venue: '' }).validate(), pathError('venue'));
  await assert.rejects(event({ eventMode: 'online', onlineMeetingUrl: 'javascript:alert(1)' }).validate(),
    pathError('onlineMeetingUrl'));
  await assert.rejects(event({ maxRegistrations: 3, registeredCount: 4 }).validate(), pathError('registeredCount'));
  await assert.rejects(event({ ticketCategories: [{ name: 'General', quantity: 3, registeredCount: 4 }] }).validate(),
    pathError('ticketCategories.0.registeredCount'));
  await assert.rejects(event({ formFields: [{ label: 'Track', type: 'dropdown', options: ['Design', 'design'] }] }).validate(),
    pathError('formFields.0.options'));
  await assert.rejects(event({ formFields: [{ id: 'same', label: 'Name', type: 'text' }, { id: 'same', label: 'Track', type: 'text' }] }).validate(),
    pathError('formFields'));
});

test('preserves a registration snapshot independently of later event edits', async () => {
  const doc = event({ formFields: [{ label: 'Email address', type: 'email', required: true }] });
  const fieldId = doc.formFields[0].id;
  const registration = new Registration({
    registrationId: 'EF-example',
    eventId: doc.id,
    organizationId: doc.organizationId,
    ticketCategoryId: doc.ticketCategories[0].id,
    ticketCategoryName: doc.ticketCategories[0].name,
    participantEmail: 'VISITOR@example.test',
    answers: [{ fieldId, value: 'visitor@example.test' }],
    formSnapshot: doc.formFields.toObject(),
  });
  doc.formFields[0].label = 'Attendee email';
  doc.ticketCategories[0].name = 'Early bird';
  await registration.validate();
  assert.equal(registration.participantEmail, 'visitor@example.test');
  assert.equal(registration.emailStatus, 'pending');
  assert.equal(registration.formSnapshot[0].label, 'Email address');
  assert.equal(registration.ticketCategoryName, 'General');
  registration.answers[0].fieldId = 'missing';
  await assert.rejects(registration.validate(), pathError('formSnapshot'));
});
