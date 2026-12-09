const { randomUUID } = require('node:crypto');
const { Schema } = require('mongoose');

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^(?=(?:\D*\d){7,15}\D*$)\+?[\d ().-]{7,24}$/;

function stableId() {
  return { type: String, default: randomUUID, required: true, trim: true, maxlength: 80 };
}

function limitedUniqueIds(max) {
  return {
    validator(items) {
      const ids = items.map((item) => item?.id);
      return items.length <= max && ids.every(Boolean) && new Set(ids).size === items.length;
    },
    message: `Use at most ${max} items with unique IDs.`,
  };
}

function integerField(minimum, defaultValue) {
  return { type: Number, min: minimum, validate: Number.isSafeInteger, default: defaultValue, required: true };
}

const formFieldTypes = ['text', 'textarea', 'email', 'phone', 'number', 'dropdown', 'radio', 'checkbox', 'date'];
const choiceFieldTypes = new Set(['dropdown', 'radio', 'checkbox']);
const formLimits = { fields: 40, label: 100, placeholder: 150, options: 30, option: 100, shortText: 250, longText: 5000 };
const choiceOptionsMessage = 'Choice fields need 1 to 30 distinct, nonempty options. Other types cannot have options.';

function validFormOptions(type, options) {
  if (!choiceFieldTypes.has(type)) return options.length === 0;
  const normalized = options.map((value) => value?.trim().toLowerCase());
  return options.length > 0 && options.length <= formLimits.options && normalized.every(Boolean)
    && new Set(normalized).size === normalized.length;
}
const formFieldSchema = new Schema({
  id: stableId(),
  label: { type: String, required: true, trim: true, maxlength: formLimits.label },
  type: { type: String, required: true, enum: formFieldTypes },
  required: { type: Boolean, default: false },
  placeholder: { type: String, trim: true, maxlength: formLimits.placeholder },
  options: {
    type: [{ type: String, trim: true, required: true, maxlength: formLimits.option }],
    validate: {
      validator(values) { return validFormOptions(this.type, values); },
      message: choiceOptionsMessage,
    },
  },
}, { _id: false });

module.exports = {
  emailPattern, phonePattern, stableId, limitedUniqueIds, integerField, formFieldSchema,
  formFieldTypes, formLimits, validFormOptions, choiceOptionsMessage,
};
