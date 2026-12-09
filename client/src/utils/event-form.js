import { Temporal } from '@js-temporal/polyfill';
import { isHttpsImageUrl } from './images.js';

export const eventSteps = [
  { title: 'Event details', fields: ['name', 'category', 'description'] },
  { title: 'Schedule and location', fields: ['timeZone', 'startTime', 'endTime', 'eventMode', 'venue', 'onlineMeetingUrl'] },
  { title: 'Organizer and media', fields: ['organizerName', 'organizerDescription', 'contactEmail', 'contactPhone', 'banner', 'logo'] },
];

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^(?=(?:\D*\d){7,15}\D*$)\+?[\d ().-]{7,24}$/;
const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export const timeZones = [...new Set([browserZone, 'UTC', ...(Intl.supportedValuesOf?.('timeZone') || [])])];

function toLocalTime(instant, timeZone) {
  return instant ? Temporal.Instant.from(instant).toZonedDateTimeISO(timeZone).toPlainDateTime().toString() : '';
}

export function eventFormValues(organization, event) {
  const timeZone = event?.timeZone || browserZone;
  return {
    name: event?.name || '',
    category: event?.category || '',
    description: event?.description || '',
    timeZone,
    startTime: toLocalTime(event?.startTime, timeZone),
    endTime: toLocalTime(event?.endTime, timeZone),
    eventMode: event?.eventMode || 'offline',
    venue: event?.venue || '',
    onlineMeetingUrl: event?.onlineMeetingUrl || '',
    organizerName: event?.organizerDetails?.name ?? organization.name,
    organizerDescription: event?.organizerDetails?.description || '',
    contactEmail: event?.contactInformation?.email ?? organization.email,
    contactPhone: event ? event.contactInformation?.phone || '' : organization.phone || '',
    banner: event?.banner || '',
    logo: event?.logo || '',
  };
}

function validZone(value) {
  if (!value || /^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function validUrl(value, protocols) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return protocols.includes(url.protocol) && value.toLowerCase().startsWith(url.protocol + '//')
      && !url.username && !url.password;
  } catch {
    return false;
  }
}

function zonedTime(value, timeZone, original) {
  const local = Temporal.PlainDateTime.from(value);
  if (original) {
    const saved = Temporal.Instant.from(original).toZonedDateTimeISO(timeZone);
    if (local.equals(saved.toPlainDateTime())) return saved;
  }
  return local.toZonedDateTime(timeZone, { disambiguation: 'reject' });
}

export function eventSubmission(values, original) {
  const fields = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()]));
  const errors = {};
  const times = {};

  for (const [key, label] of [['name', 'an event name'], ['category', 'a category'], ['description', 'an event description'], ['organizerName', 'an organizer name']]) {
    if (!fields[key]) errors[key] = `Enter ${label}.`;
  }

  const zoneIsValid = validZone(fields.timeZone);
  if (!zoneIsValid) errors.timeZone = 'Enter an IANA timezone such as Asia/Kolkata or UTC.';
  for (const [key, label] of [['startTime', 'start'], ['endTime', 'end']]) {
    if (!fields[key]) errors[key] = `Enter an event ${label} date and time.`;
    else if (zoneIsValid) {
      try {
        times[key] = zonedTime(fields[key], fields.timeZone, original?.[key]);
      } catch {
        errors[key] = 'Choose a valid time that occurs once in this timezone.';
      }
    }
  }

  if (times.startTime && times.endTime && Temporal.ZonedDateTime.compare(times.startTime, times.endTime) >= 0) {
    errors.endTime = 'The end time must be after the start time.';
  }
  if (fields.eventMode === 'offline' && !fields.venue) errors.venue = 'Enter a venue.';
  if (fields.eventMode === 'online') {
    if (!fields.onlineMeetingUrl) errors.onlineMeetingUrl = 'Enter a meeting URL.';
    else if (!validUrl(fields.onlineMeetingUrl, ['https:', 'http:'])) errors.onlineMeetingUrl = 'Enter an HTTP or HTTPS meeting URL.';
  }
  if (!emailPattern.test(fields.contactEmail)) errors.contactEmail = 'Enter a valid email address.';
  if (fields.contactPhone && !phonePattern.test(fields.contactPhone)) errors.contactPhone = 'Enter a valid phone number.';
  for (const key of ['banner', 'logo']) {
    if (fields[key] && !isHttpsImageUrl(fields[key])) errors[key] = 'Enter an HTTPS image URL.';
  }

  if (Object.keys(errors).length) return { errors };
  return {
    errors,
    payload: {
      name: fields.name,
      category: fields.category,
      description: fields.description,
      timeZone: fields.timeZone,
      date: times.startTime.toPlainDate().toString(),
      startTime: times.startTime.toInstant().toString(),
      endTime: times.endTime.toInstant().toString(),
      eventMode: fields.eventMode,
      venue: fields.eventMode === 'offline' ? fields.venue : '',
      onlineMeetingUrl: fields.eventMode === 'online' ? fields.onlineMeetingUrl : '',
      organizerDetails: { name: fields.organizerName, description: fields.organizerDescription },
      contactInformation: { email: fields.contactEmail, phone: fields.contactPhone },
      banner: fields.banner,
      logo: fields.logo,
    },
  };
}

const serverFieldNames = { organizerDetails: 'organizerName', contactInformation: 'contactEmail', date: 'startTime' };

export function eventFormError(error) {
  if (error.response?.status === 400) {
    const fields = Object.fromEntries(Object.entries(error.response.data?.errors || {})
      .map(([key, value]) => [serverFieldNames[key] || key, value]));
    return { message: 'Check the submitted details and try again.', fields };
  }
  if (error.response?.status === 409) {
    return { message: error.response.data?.message || 'This event changed. Reload and try again.', fields: {}, conflict: true };
  }
  if (error.response?.status === 404) return { message: 'This event is unavailable.', fields: {} };
  return { message: 'Couldn’t save this event. Check your connection and try again.', fields: {} };
}
