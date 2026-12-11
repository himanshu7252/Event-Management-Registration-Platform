const express = require('express');
const { waitUntil } = require('@vercel/functions');
const { createRuntimeApp } = require('./src/runtime-app');
const { connectDatabase, disconnectDatabase, isDatabaseReady } = require('./src/config/database');

const app = express();
app.disable('x-powered-by');
let api;
let configurationError;
try {
  api = createRuntimeApp({ production: true, waitUntil });
} catch (error) {
  configurationError = error;
}

let connecting;
let initialized = false;

async function openDatabase() {
  if (initialized) await disconnectDatabase();
  await connectDatabase({ maxPoolSize: 10, ensureIndexes: !initialized });
  initialized = true;
}

app.use(async (request, response) => {
  // Express can answer the browser's CORS preflight without a database connection.
  if (request.method === 'OPTIONS' && api) return api(request, response);

  try {
    if (configurationError) throw configurationError;
    if (!connecting && (!initialized || !isDatabaseReady())) {
      // Vercel may resume an instance whose MongoDB heartbeat went stale while idle.
      connecting = openDatabase().finally(() => { connecting = undefined; });
    }
    await connecting;
  } catch (error) {
    console.error('EventFlow could not initialize:', error.name, error.cause?.code || '');
    return response.set('Cache-Control', 'no-store').status(503).json({ status: 'unavailable' });
  }
  return api(request, response);
});

module.exports = app;
