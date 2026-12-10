const { z } = require('zod');
const { createEventSchema, eventDetailsErrors } = require('./events');

const publicationRevisionSchema = z.strictObject({ revision: z.int().nonnegative() });

function publicationErrors(event) {
  const details = {};
  for (const key of Object.keys(createEventSchema.shape)) {
    const value = event[key];
    if (value !== undefined) details[key] = value instanceof Date ? value.toJSON() : value;
  }

  const parsed = createEventSchema.safeParse(details);
  const errors = parsed.success ? eventDetailsErrors(parsed.data) : Object.fromEntries(
    parsed.error.issues.map((issue) => [issue.path.join('.'), issue.message]),
  );

  if (!event.ticketCategories?.length) errors.ticketCategories = 'Add at least one ticket category.';
  if (!Number.isSafeInteger(event.maxRegistrations) || event.maxRegistrations < 1) {
    errors.maxRegistrations = 'Set a positive event capacity.';
  }
  return errors;
}

module.exports = { publicationRevisionSchema, publicationErrors };
