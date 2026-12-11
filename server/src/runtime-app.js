const { createApp } = require('./app');
const { readAuthConfig } = require('./config/auth');
const { readEmailConfig, EmailConfigurationError } = require('./config/email');
const { createSmtpTransport, createConfirmationEmailSender } = require('./services/confirmation-email');
const { createCloudinaryProvider } = require('./services/cloudinary');
const { createImageService } = require('./services/image-service');
const { isDatabaseReady } = require('./config/database');

class ConfigurationError extends Error {}

function readClientOrigin(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new ConfigurationError('CLIENT_URL must be an HTTP or HTTPS origin.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
      || url.pathname !== '/' || url.search || url.hash) {
    throw new ConfigurationError('CLIENT_URL must be an HTTP or HTTPS origin without a path or credentials.');
  }
  return url.origin;
}

function configureConfirmationEmail(clientOrigin) {
  try {
    const config = readEmailConfig();
    if (!config) return undefined;
    return createConfirmationEmailSender({ transporter: createSmtpTransport(config), from: config.from, clientOrigin });
  } catch (error) {
    if (!(error instanceof EmailConfigurationError)) throw error;
    console.warn('Confirmation email is disabled. ' + error.message);
    return undefined;
  }
}

function createRuntimeApp({ production, waitUntil }) {
  const clientOrigin = readClientOrigin(process.env.CLIENT_URL ?? 'http://localhost:5173');
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
  if (!Number.isSafeInteger(trustProxyHops) || trustProxyHops < 0) {
    throw new ConfigurationError('TRUST_PROXY_HOPS must be a nonnegative integer.');
  }
  const authConfig = readAuthConfig();
  const images = createImageService(createCloudinaryProvider());
  const sendConfirmation = configureConfirmationEmail(clientOrigin);
  return createApp({ clientOrigin, isDatabaseReady, authConfig, images, sendConfirmation, waitUntil,
    production, trustProxyHops });
}

module.exports = { createRuntimeApp, ConfigurationError };
