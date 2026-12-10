import { Temporal } from '@js-temporal/polyfill';

export const emptyParticipantFilters = { search: '', ticketCategoryId: '', from: '', to: '' };

export function participantFilterParams(filters, timeZone) {
  const { search, ticketCategoryId, from, to } = filters;
  if (from && to && from > to) return { error: 'The end date must be on or after the start date.' };

  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (ticketCategoryId) params.set('ticketCategoryId', ticketCategoryId);

  try {
    const start = from && Temporal.PlainDate.from(from).toZonedDateTime(timeZone).toInstant();
    const end = to && Temporal.PlainDate.from(to).add({ days: 1 }).toZonedDateTime(timeZone).toInstant();
    if (start && end && Temporal.Instant.compare(start, end) >= 0) {
      return { error: 'Choose a date range that occurs in the event’s timezone.' };
    }
    if (start) params.set('from', start.toString());
    if (end) params.set('before', end.toString());
  } catch {
    return { error: 'Enter valid dates for the registration filter.' };
  }

  return { params };
}
