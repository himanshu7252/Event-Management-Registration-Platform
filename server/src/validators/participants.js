const { z } = require('zod');
const { timestamp } = require('./events');

const filters = z.strictObject({
  search: z.string().trim().max(120).optional(),
  ticketCategoryId: z.string().trim().min(1).max(80).optional(),
  from: timestamp.optional(),
  before: timestamp.optional(),
});

function validDateRange({ from, before }) {
  return !from || !before || Date.parse(from) < Date.parse(before);
}

const dateRangeError = { path: ['before'], message: 'Choose an end date on or after the start date.' };
const page = z.string().regex(/^\d+$/).transform(Number).pipe(z.int().min(1));
const participantListQuery = filters.extend({
  page: page.prefault('1'),
  limit: page.pipe(z.int().max(100)).prefault('20'),
}).refine(validDateRange, dateRangeError);
const participantExportQuery = filters.refine(validDateRange, dateRangeError);

module.exports = { participantListQuery, participantExportQuery };
