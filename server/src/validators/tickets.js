const { z } = require('zod');
const { ticketLimits } = require('../models/ticket-category');
const { timestamp } = require('./events');

const category = z.strictObject({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1, 'Enter a ticket category name.').max(ticketLimits.name),
  quantity: z.int().positive('Enter a whole number greater than zero.'),
});

const updateTicketsSchema = z.strictObject({
  revision: z.int().nonnegative(),
  maxRegistrations: z.int().positive('Enter a whole number greater than zero.'),
  registrationStartDate: timestamp.nullable(),
  registrationEndDate: timestamp.nullable(),
  ticketCategories: z.array(category).max(ticketLimits.categories).refine(
    (categories) => new Set(categories.map(({ id }) => id)).size === categories.length, 'Category IDs must be unique.',
  ),
}).refine(({ registrationStartDate, registrationEndDate }) => {
  return !registrationStartDate || !registrationEndDate || Date.parse(registrationStartDate) < Date.parse(registrationEndDate);
}, { path: ['registrationEndDate'], message: 'Registrations must close after they open.' });

module.exports = { updateTicketsSchema };
