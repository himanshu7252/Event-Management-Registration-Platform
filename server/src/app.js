const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { authRoutes } = require('./routes/auth');
const { publicEventRoutes } = require('./routes/public-events');
const { eventRoutes } = require('./routes/events');
const { dashboardRoutes } = require('./routes/dashboard');
const { uploadRoutes } = require('./routes/uploads');
const { createImageService, ImageUploadError } = require('./services/image-service');
const { createTokenService } = require('./services/auth-token');

function createApp({ clientOrigin, isDatabaseReady, authConfig, images = createImageService(null), sendConfirmation, waitUntil,
  production = false, trustProxyHops = 0 }) {
  const app = express();

  app.set('trust proxy', trustProxyHops);
  app.use(helmet({
    strictTransportSecurity: production,
    contentSecurityPolicy: { directives: production ? {} : { upgradeInsecureRequests: null } },
  }));
  const tokens = createTokenService(authConfig);
  app.use(cors({
    origin: [clientOrigin],
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    maxAge: 300,
  }));
  app.use('/api/events', eventRoutes(tokens));
  app.use('/api/public/events', publicEventRoutes(sendConfirmation, waitUntil));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_request, response) => {
    response.set('Cache-Control', 'no-store');
    const ready = isDatabaseReady();
    response.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' });
  });

  app.use('/api/auth', authRoutes(tokens, images));
  app.use('/api/dashboard', dashboardRoutes(tokens));
  app.use('/api/uploads', uploadRoutes(tokens, images));

  app.use((_request, response) => {
    response.status(404).json({ message: 'This route was not found.' });
  });

  app.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);
    if (error instanceof ImageUploadError) {
      return response.status(error.status).json({ message: error.message, errors: { [error.field]: error.message } });
    }
    if (error instanceof URIError && error.status === 400) {
      return response.status(400).json({ message: 'The request URL is invalid.' });
    }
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
