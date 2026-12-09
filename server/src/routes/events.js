const { Router } = require('express');
const { authenticate } = require('../middleware/authenticate');
const { validateBody } = require('../middleware/validate-body');
const { createEventSchema, updateEventSchema } = require('../validators/events');
const { createEvent, listEvents, getEvent, updateEvent, deleteEvent } = require('../controllers/events');

function eventRoutes(tokens) {
  const router = Router();

  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.use(authenticate(tokens));

  router.param('id', (_request, response, next, id) => {
    if (!/^[a-f\d]{24}$/i.test(id)) {
      return response.status(400).json({ message: 'Invalid event ID.' });
    }
    return next();
  });

  router.route('/')
    .get(listEvents)
    .post(validateBody(createEventSchema), createEvent);

  router.route('/:id')
    .get(getEvent)
    .patch(validateBody(updateEventSchema), updateEvent)
    .delete(deleteEvent);

  return router;
}

module.exports = { eventRoutes };
