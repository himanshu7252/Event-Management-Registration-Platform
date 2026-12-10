const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ticketAvailability } = require('../src/utils/ticket-availability');

const event = {
  status: 'published',
  registrationsOpen: true,
  maxRegistrations: 10,
  registeredCount: 7,
  registrationStartDate: '2035-04-03T08:00:00Z',
  registrationEndDate: '2035-04-03T20:00:00Z',
  ticketCategories: [
    { id: 'general', quantity: 8, registeredCount: 5 },
    { id: 'student', quantity: 3, registeredCount: 2 },
  ],
};
const openTime = Date.parse(event.registrationStartDate);
const closeTime = Date.parse(event.registrationEndDate);

test('availability respects both category inventory and the shared event limit', () => {
  assert.deepEqual(ticketAvailability(event, openTime), {
    status: 'open', remainingSeats: 3, categories: [{ id: 'general', remainingSeats: 3 }, { id: 'student', remainingSeats: 1 }],
  });
  assert.equal(ticketAvailability({ ...event, maxRegistrations: 12 }, openTime).remainingSeats, 4);
  assert.equal(ticketAvailability({ ...event, maxRegistrations: 8 }, openTime).categories[0].remainingSeats, 1);
  assert.equal(ticketAvailability({ ...event, maxRegistrations: 7 }, openTime).status, 'sold-out');
  const full = [{ id: 'student', quantity: 2, registeredCount: 2 }];
  assert.equal(ticketAvailability({ ...event, ticketCategories: full }, openTime).status, 'sold-out');
  assert.equal(ticketAvailability({ ...event, ticketCategories: [] }, openTime).status, 'no-tickets');
});

test('the window opens at its start and closes at its deadline without overwriting organizer controls', () => {
  assert.equal(ticketAvailability(event, openTime - 1).status, 'scheduled');
  assert.equal(ticketAvailability(event, openTime).status, 'open');
  assert.equal(ticketAvailability(event, closeTime - 1).status, 'open');
  assert.equal(ticketAvailability(event, closeTime).status, 'ended');
  assert.equal(ticketAvailability({ ...event, registrationsOpen: false }, openTime).status, 'closed');
  assert.equal(ticketAvailability({ ...event, status: 'cancelled' }, openTime).status, 'cancelled');
  assert.equal(ticketAvailability({ ...event, status: 'draft' }, openTime).status, 'draft');
  assert.equal(ticketAvailability({ ...event, registrationStartDate: null, registrationEndDate: null }, closeTime).status, 'open');
});

test('stops accepting registrations at the event end even when the registration deadline is later', () => {
  const eventEnd = openTime + 1000;
  assert.equal(ticketAvailability({ ...event, endTime: new Date(eventEnd) }, eventEnd - 1).status, 'open');
  assert.equal(ticketAvailability({ ...event, endTime: new Date(eventEnd) }, eventEnd).status, 'ended');
});
