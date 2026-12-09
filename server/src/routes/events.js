const { Router, json } = require('express');
const { authenticate } = require('../middleware/authenticate');
const { validateBody } = require('../middleware/validate-body');
const { createEventSchema, updateEventSchema } = require('../validators/events');
const { landingSectionsSchema } = require('../validators/landing-page');
const { createEvent, listEvents, getEvent, updateEvent, updateLandingSections, deleteEvent } = require('../controllers/events');

function eventRoutes(tokens) {
  const router = Router();
  const parseEventBody = json({ limit: '100kb' });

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
    .post(parseEventBody, validateBody(createEventSchema), createEvent);

  router.patch('/:id/landing-page', json({ limit: '9mb' }), validateBody(landingSectionsSchema, { nested: true }), updateLandingSections);

  router.route('/:id')
    .get(getEvent)
    .patch(parseEventBody, validateBody(updateEventSchema), updateEvent)
    .delete(deleteEvent);

  return router;
}

module.exports = { eventRoutes };
