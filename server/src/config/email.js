const { z } = require('zod');

class EmailConfigurationError extends Error {}

function readEmailConfig(env = process.env) {
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS;
  const from = env.EMAIL_FROM?.trim();
  if (!user && !pass && !from) return null;

  if (!user || !pass?.trim() || !z.email().safeParse(from).success) {
    throw new EmailConfigurationError('Set SMTP_USER, SMTP_PASS, and a valid EMAIL_FROM to enable confirmation email.');
  }

  const host = env.SMTP_HOST?.trim() || 'sandbox.smtp.mailtrap.io';
  const port = Number(env.SMTP_PORT?.trim() || 2525);
  if (!/^[a-z0-9.-]+$/i.test(host) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new EmailConfigurationError('SMTP_HOST must be a hostname and SMTP_PORT must be a valid port.');
  }

  return { host, port, user, pass, from };
}

module.exports = { EmailConfigurationError, readEmailConfig };
