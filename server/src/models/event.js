const { Schema, model } = require('mongoose');
const { emailPattern, phonePattern, stableId, limitedUniqueIds, integerField, formFieldSchema, formLimits } = require('./fields');

const { landingPageSchema } = require('./landing-page');

const embedded = { _id: false };

const ticketCategorySchema = new Schema({
  id: stableId(),
  name: { type: String, required: true, trim: true, maxlength: 100 },
  quantity: integerField(1),
  registeredCount: {
    ...integerField(0, 0),
    validate: {
      validator(value) { return Number.isSafeInteger(value) && value <= this.quantity; },
      message: 'Ticket registrations must be an integer within the ticket quantity.',
    },
  },
}, embedded);

function calendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value + 'T');
}

function webUrl(value) {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function validTimeZone(value) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const eventSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
  name: { type: String, required: true, trim: true, maxlength: 150 },
  slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 120, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
  description: { type: String, required: true, trim: true, maxlength: 5000 },
  category: { type: String, required: true, trim: true, maxlength: 100 },
  date: { type: String, required: true, validate: { validator: calendarDate, message: 'Use a valid YYYY-MM-DD date.' } },
  startTime: { type: Date, required: true },
  endTime: {
    type: Date,
    required: true,
    validate: { validator(value) { return !this.startTime || value > this.startTime; }, message: 'Event end time must follow its start time.' },
  },
  timeZone: { type: String, default: 'UTC', validate: { validator: validTimeZone, message: 'Use an IANA timezone.' } },
  eventMode: { type: String, enum: ['online', 'offline'], required: true },
  venue: { type: String, trim: true, maxlength: 300, required() { return this.eventMode === 'offline'; } },
  onlineMeetingUrl: {
    type: String, trim: true, maxlength: 1000, required() { return this.eventMode === 'online'; },
    validate: { validator: webUrl, message: 'Use an HTTP or HTTPS meeting URL without credentials.' },
  },
  organizerDetails: {
    name: { type: String, trim: true, required: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000 },
  },
  contactInformation: {
    email: { type: String, trim: true, lowercase: true, required: true, maxlength: 254, match: emailPattern },
    phone: { type: String, trim: true, match: phonePattern },
  },
  banner: { type: String, trim: true, maxlength: 1000 },
  logo: { type: String, trim: true, maxlength: 1000 },
  landingPage: { type: landingPageSchema, default: () => ({}) },
  formFields: { type: [formFieldSchema], validate: limitedUniqueIds(formLimits.fields) },
  ticketCategories: { type: [ticketCategorySchema], validate: limitedUniqueIds(20) },
  maxRegistrations: integerField(1, 100),
  registeredCount: {
    ...integerField(0, 0),
    validate: {
      validator(value) { return Number.isSafeInteger(value) && value <= this.maxRegistrations; },
      message: 'Event registrations must be an integer within event capacity.',
    },
  },
  registrationStartDate: Date,
  registrationEndDate: {
    type: Date,
    validate: {
      validator(value) { return !this.registrationStartDate || value > this.registrationStartDate; },
      message: 'Registration must end after it opens.',
    },
  },
  registrationsOpen: { type: Boolean, default: false },
  status: { type: String, enum: ['draft', 'published', 'cancelled'], default: 'draft' },
}, { timestamps: true });

eventSchema.index({ slug: 1 }, { unique: true });
eventSchema.index({ organizationId: 1, startTime: 1 });

module.exports = model('Event', eventSchema);
