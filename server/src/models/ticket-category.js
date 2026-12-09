const { Schema } = require('mongoose');
const { stableId, integerField } = require('./fields');

const ticketLimits = { categories: 20, name: 100 };
const ticketCategorySchema = new Schema({
  id: stableId(),
  name: { type: String, required: true, trim: true, maxlength: ticketLimits.name },
  quantity: integerField(1),
  registeredCount: {
    ...integerField(0, 0),
    validate: {
      validator(value) { return Number.isSafeInteger(value) && value <= this.quantity; },
      message: 'Ticket registrations must be an integer within the ticket quantity.',
    },
  },
}, { _id: false });

module.exports = { ticketCategorySchema, ticketLimits };
