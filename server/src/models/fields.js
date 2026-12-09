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

const optionsTypes = new Set(['dropdown', 'radio', 'checkbox']);
const formFieldSchema = new Schema({
  id: stableId(),
  label: { type: String, required: true, trim: true, maxlength: 100 },
  type: { type: String, required: true, enum: ['text', 'textarea', 'email', 'phone', 'number', 'dropdown', 'radio', 'checkbox', 'date'] },
  required: { type: Boolean, default: false },
  placeholder: { type: String, trim: true, maxlength: 150 },
  options: {
    type: [{ type: String, trim: true, required: true, maxlength: 100 }],
    validate: {
      validator(values) {
        if (!optionsTypes.has(this.type)) return values.length === 0;
        const normalized = values.map((value) => value?.trim().toLowerCase());
        return values.length > 0 && values.length <= 30 && normalized.every(Boolean)
          && new Set(normalized).size === normalized.length;
      },
      message: 'Choice fields need 1 to 30 distinct, nonempty options. Other types cannot have options.',
    },
  },
}, { _id: false });

module.exports = { emailPattern, phonePattern, stableId, limitedUniqueIds, integerField, formFieldSchema };
