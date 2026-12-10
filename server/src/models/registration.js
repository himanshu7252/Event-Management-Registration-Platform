const { Schema, model } = require('mongoose');
const { emailPattern, phonePattern, formFieldSchema } = require('./fields');

const answerSchema = new Schema({
  fieldId: { type: String, required: true, trim: true, maxlength: 80 },
  value: {
    type: Schema.Types.Mixed,
    required: true,
    validate: {
      validator(value) {
        return (typeof value === 'string' && value.length <= 5000)
          || Number.isFinite(value) || typeof value === 'boolean'
          || (Array.isArray(value) && value.length <= 30 && value.every((item) => typeof item === 'string' && item.length <= 100));
      },
      message: 'Use text, a number, a Boolean, or a list of choices.',
    },
  },
}, { _id: false });

const registrationSchema = new Schema({
  registrationId: { type: String, required: true, trim: true, maxlength: 80 },
  requestId: { type: String, immutable: true, select: false },
  submissionFingerprint: { type: String, immutable: true, select: false },
  eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
  ticketCategoryId: { type: String, required: true, trim: true, maxlength: 80 },
  ticketCategoryName: { type: String, required: true, trim: true, maxlength: 100 },
  participantName: { type: String, trim: true, maxlength: 150 },
  participantEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, match: emailPattern },
  participantPhone: { type: String, trim: true, match: phonePattern },
  answers: {
    type: [answerSchema],
    validate: {
      validator(answers) {
        const fieldIds = answers.map((answer) => answer?.fieldId);
        return answers.length <= 40 && fieldIds.every(Boolean) && new Set(fieldIds).size === answers.length;
      },
      message: 'Provide at most one answer per field.',
    },
  },
  formSnapshot: {
    type: [formFieldSchema],
    immutable: true,
    validate: {
      validator(fields) {
        const fieldIds = fields.map((field) => field?.id);
        const answers = this.answers || [];
        return fields.length <= 40 && fieldIds.every(Boolean) && new Set(fieldIds).size === fields.length
          && answers.every((answer) => fieldIds.includes(answer?.fieldId));
      },
      message: 'The snapshot must contain a unique field definition for every saved answer.',
    },
  },
  emailStatus: { type: String, enum: ['pending', 'sent', 'failed'], default: 'pending' },
  emailAttemptedAt: { type: Date, select: false },
}, { timestamps: true });

registrationSchema.index({ registrationId: 1 }, { unique: true });
registrationSchema.index({ eventId: 1, requestId: 1 }, {
  unique: true, partialFilterExpression: { requestId: { $type: 'string' } },
});
registrationSchema.index({ eventId: 1, createdAt: -1 });
registrationSchema.index({ eventId: 1, ticketCategoryId: 1, createdAt: -1 });
registrationSchema.index({ organizationId: 1, createdAt: -1 });
registrationSchema.index({ eventId: 1, participantName: 1 }, { collation: { locale: 'en', strength: 2 } });
registrationSchema.index({ eventId: 1, participantEmail: 1 });
registrationSchema.index({ eventId: 1, participantPhone: 1 });

module.exports = model('Registration', registrationSchema);
