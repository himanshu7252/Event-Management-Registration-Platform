const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const { createAuthController } = require('../controllers/auth');
const { authenticate } = require('../middleware/authenticate');
const { validateBody } = require('../middleware/validate-body');
const { createTokenService } = require('../services/auth-token');
const { registerSchema, loginSchema } = require('../validators/auth');

function authRoutes(authConfig) {
  const router = Router();
  const tokens = createTokenService(authConfig);
  const controller = createAuthController(tokens);

  const limitCredentials = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 25,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Too many authentication attempts. Try again later.' },
  });

  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.post('/register', limitCredentials, validateBody(registerSchema), controller.register);
  router.post('/login', limitCredentials, validateBody(loginSchema), controller.login);
  router.get('/me', authenticate(tokens), controller.me);

  return router;
}

module.exports = { authRoutes };
