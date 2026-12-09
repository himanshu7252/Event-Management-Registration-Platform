const { z } = require('zod');
const { phonePattern } = require('../models/fields');

function requiredText(max) {
  return z.string().trim().min(1, 'This field is required.').max(max);
}

function optionalText(max) {
  return z.string().trim().max(max).optional();
}

function optionalUrl(protocols) {
  return z.string().trim().max(1000).refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return protocols.includes(url.protocol) && value.toLowerCase().startsWith(url.protocol + '//')
        && !url.username && !url.password;
    } catch {
      return false;
    }
  }, protocols.length === 1 ? 'Enter an HTTPS URL without credentials.' : 'Enter an HTTP or HTTPS URL without credentials.').optional();
}

const timeZone = z.string().trim().max(80).refine((value) => {
  if (!value || /^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, 'Use an IANA timezone such as Asia/Kolkata or UTC.');

const organizerDetails = z.strictObject({
  name: requiredText(120),
  description: optionalText(1000),
});

const contactInformation = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid contact email address.')),
  phone: z.union([z.string().trim().regex(phonePattern, 'Enter a valid contact phone number.'), z.literal('')]).optional(),
});

const timestamp = z.iso.datetime({ offset: true, error: 'Enter an ISO 8601 timestamp with a timezone offset or Z.' });
const eventFields = z.strictObject({
  name: requiredText(150),
  description: requiredText(5000),
  category: requiredText(100),
  date: z.iso.date('Enter a valid date in YYYY-MM-DD format.'),
  startTime: timestamp,
  endTime: timestamp,
  timeZone,
  eventMode: z.enum(['online', 'offline']),
  venue: optionalText(300),
  onlineMeetingUrl: optionalUrl(['http:', 'https:']),
  organizerDetails,
  contactInformation,
  banner: optionalUrl(['https:']),
  logo: optionalUrl(['https:']),
});

function localDate(timestamp, timeZone) {
  const format = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const { year, month, day } = Object.fromEntries(format.formatToParts(timestamp).map(({ type, value }) => [type, value]));
  return `${year.padStart(4, '0')}-${month}-${day}`;
}

function eventDetailsErrors(details) {
  const errors = {};
  const startsAt = new Date(details.startTime);
  const endsAt = new Date(details.endTime);

  if (!Number.isFinite(+startsAt)) errors.startTime = 'Enter a valid start time.';
  if (!Number.isFinite(+endsAt) || endsAt <= startsAt) errors.endTime = 'The end time must be after the start time.';
  if (!errors.startTime && localDate(startsAt, details.timeZone || 'UTC') !== details.date) {
    errors.date = 'The date must match the start time in the event timezone.';
  }
  if (details.eventMode === 'offline' && !details.venue?.trim()) errors.venue = 'Enter a venue for an in-person event.';
  if (details.eventMode === 'online' && !details.onlineMeetingUrl?.trim()) errors.onlineMeetingUrl = 'Enter a meeting URL for an online event.';
  return errors;
}

function nonempty(fields) {
  return Object.keys(fields).length > 0;
}

const createEventSchema = eventFields.extend({ timeZone: timeZone.default('UTC') });
const updateEventSchema = eventFields.partial().extend({
  organizerDetails: organizerDetails.partial().refine(nonempty, 'Provide at least one organizer detail.').optional(),
  contactInformation: contactInformation.partial().refine(nonempty, 'Provide at least one contact detail.').optional(),
}).refine(nonempty, 'Provide at least one event field to update.');

module.exports = { createEventSchema, updateEventSchema, eventDetailsErrors };
