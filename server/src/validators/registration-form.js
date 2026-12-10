const { z } = require('zod');
const { phonePattern, formFieldTypes, formLimits, validFormOptions, choiceOptionsMessage } = require('../models/fields');

const fieldId = z.string().trim().min(1).max(80);
const field = z.strictObject({
  id: fieldId,
  label: z.string().trim().min(1, 'Enter a field label.').max(formLimits.label),
  type: z.enum(formFieldTypes),
  required: z.boolean().default(false),
  placeholder: z.string().trim().max(formLimits.placeholder).default(''),
  options: z.array(z.string().trim().min(1, 'Enter an option.').max(formLimits.option)).max(formLimits.options).default([]),
}).refine(({ type, options }) => validFormOptions(type, options), { path: ['options'], message: choiceOptionsMessage });

const formFields = z.array(field).max(formLimits.fields).refine(
  (fields) => new Set(fields.map(({ id }) => id)).size === fields.length, 'Field IDs must be unique.',
);

const registrationFormUpdateSchema = z.strictObject({ revision: z.int().nonnegative(), formFields });
const answer = z.strictObject({ fieldId, value: z.unknown().refine((value) => value !== undefined, 'Provide an answer value.') });
const registrationAnswersSchema = z.strictObject({
  participantEmail: z.string().max(500).optional(),
  answers: z.array(answer).max(formLimits.fields),
});
const publicRegistrationSchema = registrationAnswersSchema.extend({
  ticketCategoryId: z.string({ error: 'Choose a ticket category.' }).trim().min(1, 'Choose a ticket category.').max(80),
  requestId: z.uuid().optional(),
});
const registrationFormPreviewSchema = registrationAnswersSchema.extend({ formFields: formFields.optional() });
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const date = z.iso.date();

function answerError(field, value) {
  switch (field.type) {
    case 'text':
      return typeof value === 'string' && value.length <= formLimits.shortText ? '' : 'Enter up to 250 characters.';
    case 'textarea':
      return typeof value === 'string' && value.length <= formLimits.longText ? '' : 'Enter up to 5,000 characters.';
    case 'email':
      return email.safeParse(value).success ? '' : 'Enter a valid email address.';
    case 'phone':
      return typeof value === 'string' && phonePattern.test(value) ? '' : 'Enter a valid phone number with 7 to 15 digits.';
    case 'number':
      return Number.isFinite(value) ? '' : 'Enter a valid number.';
    case 'date':
      return date.safeParse(value).success ? '' : 'Enter a valid date.';
    case 'dropdown':
    case 'radio':
      return field.options.includes(value) ? '' : 'Choose one of the available options.';
    case 'checkbox':
      return Array.isArray(value) && value.length <= field.options.length && new Set(value).size === value.length
        && value.every((choice) => field.options.includes(choice)) ? '' : 'Choose only the available options, once each.';
    default:
      return 'This field type is unsupported.';
  }
}

function validateRegistrationAnswers(fields, submission) {
  const errors = {};
  const participantEmail = email.safeParse(submission.participantEmail);
  if (!participantEmail.success) {
    errors.participantEmail = submission.participantEmail?.trim()
      ? 'Enter a valid email address.' : 'Enter your email address.';
  }

  const ids = new Set(fields.map(({ id }) => id));
  const submitted = new Map();
  const answers = [];
  for (const { fieldId, value } of submission.answers) {
    if (!ids.has(fieldId) || submitted.has(fieldId)) {
      errors.answers = 'Send one answer per configured field.';
    } else {
      submitted.set(fieldId, value);
    }
  }

  for (const field of fields) {
    const input = submitted.get(field.id);
    let value = typeof input === 'string' ? input.trim() : input;
    const empty = value === undefined || value === '' || (field.type === 'checkbox' && Array.isArray(value) && value.length === 0);
    const problem = empty ? (field.required ? 'This field is required.' : '') : answerError(field, value);
    if (problem) {
      errors['answer.' + field.id] = problem;
    } else if (!empty) {
      if (field.type === 'email') value = value.toLowerCase();
      answers.push({ fieldId: field.id, value });
    }
  }
  return { errors, participantEmail: participantEmail.data, answers };
}

module.exports = {
  registrationFormUpdateSchema, registrationFormPreviewSchema, registrationAnswersSchema, publicRegistrationSchema,
  validateRegistrationAnswers,
};
