import { Temporal } from '@js-temporal/polyfill';

export function toLocalTime(instant, timeZone) {
  return instant ? Temporal.Instant.from(instant).toZonedDateTimeISO(timeZone).toPlainDateTime().toString() : '';
}

export function zonedTime(value, timeZone, original) {
  const local = Temporal.PlainDateTime.from(value);
  if (original) {
    const saved = Temporal.Instant.from(original).toZonedDateTimeISO(timeZone);
    if (local.equals(saved.toPlainDateTime())) return saved;
  }
  return local.toZonedDateTime(timeZone, { disambiguation: 'reject' });
}
