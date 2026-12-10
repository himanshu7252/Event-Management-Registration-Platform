const { once } = require('node:events');
const { createApp } = require('./app');
const { readAuthConfig, AuthConfigurationError } = require('./config/auth');
const { readEmailConfig, EmailConfigurationError } = require('./config/email');
const { createSmtpTransport, createConfirmationEmailSender } = require('./services/confirmation-email');
const { createCloudinaryProvider } = require('./services/cloudinary');
const { createImageService } = require('./services/image-service');
const { connectDatabase, disconnectDatabase, isDatabaseReady, DatabaseStartupError } = require('./config/database');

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

async function start() {
  const port = Number(process.env.PORT ?? 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigurationError('PORT must be an integer between 1 and 65535.');
  }

  const production = process.env.NODE_ENV === 'production';
  const clientOrigin = readClientOrigin(process.env.CLIENT_URL ?? 'http://localhost:5173');
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
  if (!Number.isSafeInteger(trustProxyHops) || trustProxyHops < 0) {
    throw new ConfigurationError('TRUST_PROXY_HOPS must be a nonnegative integer.');
  }
  const host = production ? '0.0.0.0' : '127.0.0.1';
  const authConfig = readAuthConfig();
  await connectDatabase();

  const images = createImageService(createCloudinaryProvider());
  const sendConfirmation = configureConfirmationEmail(clientOrigin);
  const server = createApp({ clientOrigin, isDatabaseReady, authConfig, images, sendConfirmation,
    production, trustProxyHops }).listen(port, host);
  await once(server, 'listening');
  console.log(`EventFlow API listening on http://${host}:${port} with MongoDB connected.`);

  function stop() {
    const deadline = setTimeout(() => process.exit(1), 10000).unref();
    server.close(async (error) => {
      if (error) process.exitCode = 1;
      try {
        await disconnectDatabase();
      } catch {
        console.error('MongoDB could not disconnect cleanly.');
        process.exitCode = 1;
      } finally {
        clearTimeout(deadline);
      }
    });
  }

  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

start().catch(async (error) => {
  if (error instanceof ConfigurationError || error instanceof AuthConfigurationError || error instanceof DatabaseStartupError) {
    console.error(error.message);
  } else if (error.code === 'EADDRINUSE') {
    console.error('The API port is already in use. Set PORT in server/.env.');
  } else {
    console.error('EventFlow API could not start.', error.code || error.name);
  }
  await disconnectDatabase().catch(() => {});
  process.exitCode = 1;
});
