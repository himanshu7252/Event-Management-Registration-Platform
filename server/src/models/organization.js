const { Schema, model } = require('mongoose');
const { emailPattern, phonePattern } = require('./fields');

const bcryptHashPattern = /^\$2[aby]\$(?:1\d|2\d|3[01])\$[./A-Za-z0-9]{53}$/;

function hidePasswordHash(_organization, data) {
  delete data.passwordHash;
  return data;
}

const organizationSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, match: emailPattern },
  phone: { type: String, required: true, trim: true, match: phonePattern },
  passwordHash: { type: String, required: true, select: false, match: bcryptHashPattern },
  logo: { type: String, trim: true, maxlength: 1000 },
  description: { type: String, trim: true, maxlength: 1200 },
  isActive: { type: Boolean, default: true },
}, {
  timestamps: true,
  toJSON: { transform: hidePasswordHash },
  toObject: { transform: hidePasswordHash },
});

organizationSchema.index({ email: 1 }, { unique: true });

module.exports = model('Organization', organizationSchema);
