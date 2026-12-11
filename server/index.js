const express = require('express');
const { waitUntil } = require('@vercel/functions');
const { createRuntimeApp } = require('./src/runtime-app');
const { connectDatabase } = require('./src/config/database');

const app = express();
app.disable('x-powered-by');
let api;
let configurationError;
try {
  api = createRuntimeApp({ production: true, waitUntil });
} catch (error) {
  configurationError = error;
}

let ready;
app.use(async (request, response) => {
  try {
    if (configurationError) throw configurationError;
    ready ??= connectDatabase({ maxPoolSize: 10 }).catch((error) => {
      ready = undefined;
      throw error;
    });
    await ready;
  } catch (error) {
    console.error('EventFlow could not initialize:', error.name, error.cause?.code || '');
    return response.set('Cache-Control', 'no-store').status(503).json({ status: 'unavailable' });
  }
  return api(request, response);
});

module.exports = app;
