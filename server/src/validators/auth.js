const { z } = require('zod');
const { phonePattern } = require('../models/fields');

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'));
const password = z.string().min(1, 'Enter a password.')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72 && !value.includes('\u0000'),
    'Use up to 72 UTF-8 bytes with no null characters.');

const logo = z.string().trim().max(1000).refine((value) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && value.toLowerCase().startsWith('https://')
      && !url.username && !url.password;
  } catch {
    return false;
  }
}, 'Use an HTTPS image URL without credentials.');

const registerSchema = z.strictObject({
  name: z.string().trim().min(1, 'Enter your organization name.').max(120),
  email,
  phone: z.string().trim().regex(phonePattern, 'Enter a valid phone number.'),
  password: password.refine((value) => Array.from(value).length >= 10, 'Use at least 10 characters.'),
  logo: logo.default(''),
  description: z.string().trim().max(1200).default(''),
});

const loginSchema = z.strictObject({ email, password });

module.exports = { registerSchema, loginSchema };
