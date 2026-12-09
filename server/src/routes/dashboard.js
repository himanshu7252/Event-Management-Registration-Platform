const { Router } = require('express');
const { dashboardStats } = require('../controllers/dashboard');
const { authenticate } = require('../middleware/authenticate');

function dashboardRoutes(tokens) {
  const router = Router();
  router.get('/stats', (_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  }, authenticate(tokens), dashboardStats);
  return router;
}

module.exports = { dashboardRoutes };
