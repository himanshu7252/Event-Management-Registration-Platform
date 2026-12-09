import { Temporal } from '@js-temporal/polyfill';
import { toLocalTime, zonedTime } from './event-time.js';

export const categoryLimit = 20;
export const categoryNameLimit = 100;

export function ticketSettings(event) {
  const zone = event.timeZone || 'UTC';
  return {
    maxRegistrations: String(event.maxRegistrations ?? 100),
    registrationStartDate: toLocalTime(event.registrationStartDate, zone),
    registrationEndDate: toLocalTime(event.registrationEndDate, zone),
    ticketCategories: (event.ticketCategories ?? []).map(({ id, name, quantity }) => ({ id, name, quantity: String(quantity) })),
  };
}

function positiveInteger(value) {
  const number = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(number) && number > 0;
}

export function ticketSubmission(settings, event) {
  const errors = {};
  const times = {};
  const zone = event.timeZone || 'UTC';
  const capacity = Number(settings.maxRegistrations);
  const booked = new Map((event.ticketCategories ?? []).map(({ id, registeredCount }) => [id, registeredCount ?? 0]));

  if (!positiveInteger(settings.maxRegistrations)) errors.maxRegistrations = 'Enter a whole number greater than zero.';
  else if (capacity < event.registeredCount) {
    errors.maxRegistrations = 'Event capacity must cover the ' + event.registeredCount + ' existing registrations.';
  }

  for (const key of ['registrationStartDate', 'registrationEndDate']) {
    if (!settings[key]) continue;
    try {
      times[key] = zonedTime(settings[key], zone, event[key]);
    } catch {
      errors[key] = 'Choose a valid time that occurs once in this timezone.';
    }
  }
  if (times.registrationStartDate && times.registrationEndDate
    && Temporal.ZonedDateTime.compare(times.registrationStartDate, times.registrationEndDate) >= 0) {
    errors.registrationEndDate = 'Registrations must close after they open.';
  }

  const ticketCategories = settings.ticketCategories.map(({ id, name, quantity }, index) => {
    const path = 'ticketCategories.' + index;
    const count = booked.get(id) ?? 0;
    if (!name.trim()) errors[path + '.name'] = 'Enter a ticket category name.';
    if (!positiveInteger(quantity)) errors[path + '.quantity'] = 'Enter a whole number greater than zero.';
    else if (Number(quantity) < count) {
      errors[path + '.quantity'] = 'Quantity must cover the ' + count + ' existing registrations.';
    }
    return { id, name: name.trim(), quantity: Number(quantity) };
  });

  if (Object.keys(errors).length) return { errors };
  return {
    errors,
    payload: {
      revision: event.revision ?? 0,
      maxRegistrations: capacity,
      registrationStartDate: times.registrationStartDate?.toInstant().toString() ?? null,
      registrationEndDate: times.registrationEndDate?.toInstant().toString() ?? null,
      ticketCategories,
    },
  };
}
