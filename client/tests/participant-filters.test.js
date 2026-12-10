import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyParticipantFilters, participantFilterParams } from '../src/utils/participant-filters.js';

test('converts an inclusive event-local date filter to a half-open UTC interval', () => {
  const { params } = participantFilterParams({
    search: '  Alex ', ticketCategoryId: 'general', from: '2090-01-12', to: '2090-01-12',
  }, 'Asia/Kolkata');
  assert.deepEqual(Object.fromEntries(params), {
    search: 'Alex',
    ticketCategoryId: 'general',
    from: '2090-01-11T18:30:00Z',
    before: '2090-01-12T18:30:00Z',
  });
});

test('keeps the local calendar date across daylight saving changes and rejects reversed dates', () => {
  const filters = { ...emptyParticipantFilters, from: '2026-03-08', to: '2026-03-08' };
  const { params } = participantFilterParams(filters, 'America/New_York');
  assert.equal(params.get('from'), '2026-03-08T05:00:00Z');
  assert.equal(params.get('before'), '2026-03-09T04:00:00Z');
  assert.ok(participantFilterParams({ ...filters, to: '2026-03-07' }, 'America/New_York').error);
});
