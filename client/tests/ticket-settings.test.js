import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ticketSettings, ticketSubmission } from '../src/utils/ticket-settings.js';

const event = {
  revision: 3, timeZone: 'Asia/Kolkata', maxRegistrations: 30, registeredCount: 5,
  registrationStartDate: '2035-01-02T04:30:00.000Z', registrationEndDate: '2035-01-03T12:30:00.000Z',
  ticketCategories: [{ id: 'all', name: 'General', quantity: 10, registeredCount: 5 }],
};

test('edits a registration window in the event timezone and clears optional dates', () => {
  const values = ticketSettings(event);
  assert.equal(values.registrationStartDate, '2035-01-02T10:00:00');
  values.registrationEndDate = '';
  const { payload, errors } = ticketSubmission(values, event);
  assert.deepEqual(errors, {});
  assert.equal(payload.registrationStartDate, '2035-01-02T04:30:00Z');
  assert.equal(payload.registrationEndDate, null);
  assert.deepEqual(payload.ticketCategories, [{ id: 'all', name: 'General', quantity: 10 }]);
});

test('validates the registration window and protects booked seats in the editor', () => {
  const values = ticketSettings(event);
  values.maxRegistrations = '3';
  values.registrationEndDate = values.registrationStartDate;
  values.ticketCategories[0].quantity = '2';
  assert.deepEqual(Object.keys(ticketSubmission(values, event).errors).sort(), [
    'maxRegistrations', 'registrationEndDate', 'ticketCategories.0.quantity',
  ]);
});

test('preserves the instant of a saved window date during a repeated local hour', () => {
  const legacy = { ...event, timeZone: 'America/New_York', registrationStartDate: '2035-11-04T06:30:00Z', registrationEndDate: null };
  const values = ticketSettings(legacy);
  assert.equal(values.registrationStartDate, '2035-11-04T01:30:00');
  assert.equal(ticketSubmission(values, legacy).payload.registrationStartDate, '2035-11-04T06:30:00Z');
  values.registrationStartDate = '2035-11-04T01:45';
  assert.ok(ticketSubmission(values, legacy).errors.registrationStartDate);
});
