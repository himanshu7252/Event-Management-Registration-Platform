import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventFormValues, eventSubmission } from '../src/utils/event-form.js';

const organization = { name: 'Studio Example', email: 'organizer@example.test', phone: '+91 98765 43210' };

function draft(overrides = {}) {
  return {
    ...eventFormValues(organization),
    name: 'Design workshop',
    category: 'Workshop',
    description: 'A workshop for organizers.',
    timeZone: 'Asia/Kolkata',
    startTime: '2030-01-12T00:30',
    endTime: '2030-01-12T02:00',
    venue: 'Studio Hall',
    ...overrides,
  };
}

test('keeps the event date in its selected timezone when the UTC date is different', () => {
  const { payload, errors } = eventSubmission(draft());
  assert.deepEqual(errors, {});
  assert.equal(payload.date, '2030-01-12');
  assert.equal(payload.startTime, '2030-01-11T19:00:00Z');
  assert.equal(payload.timeZone, 'Asia/Kolkata');
});

test('rejects missing and ambiguous local times during daylight saving changes', () => {
  for (const [startTime, endTime] of [
    ['2024-03-10T02:30', '2024-03-10T04:00'],
    ['2024-11-03T01:30', '2024-11-03T03:00'],
  ]) {
    const { errors, payload } = eventSubmission(draft({ timeZone: 'America/New_York', startTime, endTime }));
    assert.ok(errors.startTime);
    assert.equal(payload, undefined);
  }
});

test('preserves an existing event’s exact instant during a repeated local hour', () => {
  const original = {
    name: 'Autumn workshop',
    category: 'Workshop',
    description: 'An existing event with an explicit offset.',
    timeZone: 'America/New_York',
    startTime: '2024-11-03T06:30:00.000Z',
    endTime: '2024-11-03T07:30:00.000Z',
    eventMode: 'offline',
    venue: 'Studio Hall',
    organizerDetails: { name: organization.name },
    contactInformation: { email: organization.email },
  };
  const { payload, errors } = eventSubmission(eventFormValues(organization, original), original);
  assert.deepEqual(errors, {});
  assert.equal(new Date(payload.startTime).toISOString(), original.startTime);
});

test('submits only the location field for the selected event format', () => {
  const { payload, errors } = eventSubmission(draft({ onlineMeetingUrl: 'an unfinished link' }));
  assert.deepEqual(errors, {});
  assert.equal(payload.venue, 'Studio Hall');
  assert.equal(payload.onlineMeetingUrl, '');
});
