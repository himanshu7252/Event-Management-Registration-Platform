const express = require('express');
const cors = require('cors');
const { authRoutes } = require('./routes/auth');
const { eventRoutes } = require('./routes/events');
const { dashboardRoutes } = require('./routes/dashboard');
const { createTokenService } = require('./services/auth-token');

function createApp({ clientOrigin, isDatabaseReady, authConfig }) {
  const app = express();

  app.disable('x-powered-by');
  app.use(cors({ origin: [clientOrigin] }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_request, response) => {
    response.set('Cache-Control', 'no-store');
    const ready = isDatabaseReady();
    response.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' });
  });

  const tokens = createTokenService(authConfig);
  app.use('/api/auth', authRoutes(tokens));
  app.use('/api/events', eventRoutes(tokens));
  app.use('/api/dashboard', dashboardRoutes(tokens));

  app.use((_request, response) => {
    response.status(404).json({ message: 'This route was not found.' });
  });

  app.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);
    if (error.type === 'entity.parse.failed') {
      return response.status(400).json({ message: 'Send a valid JSON request.' });
    }
    if (error.type === 'entity.too.large') {
      return response.status(413).json({ message: 'The request body is too large.' });
    }
    console.error('Unhandled API error:', error.name);
    return response.status(500).json({ message: 'Something went wrong on the server.' });
  });

  return app;
}

module.exports = { createApp };
