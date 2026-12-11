const { once } = require('node:events');
const { ConfigurationError, createRuntimeApp } = require('./runtime-app');
const { AuthConfigurationError } = require('./config/auth');
const { connectDatabase, disconnectDatabase, DatabaseStartupError } = require('./config/database');

async function start() {
  const port = Number(process.env.PORT ?? 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigurationError('PORT must be an integer between 1 and 65535.');
  }

  const production = process.env.NODE_ENV === 'production';
  const host = production ? '0.0.0.0' : '127.0.0.1';
  const app = createRuntimeApp({ production });
  await connectDatabase();
  const server = app.listen(port, host);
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
