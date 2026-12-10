const { Router, json } = require('express');
const { authenticate } = require('../middleware/authenticate');
const { validateBody } = require('../middleware/validate-body');
const { listParticipants, getParticipant, exportParticipants } = require('../controllers/participants');
const { createEventSchema, updateEventSchema } = require('../validators/events');
const { publicationRevisionSchema } = require('../validators/publication');
const { updateTicketsSchema } = require('../validators/tickets');
const { landingPageUpdateSchema } = require('../validators/landing-page');
const { registrationFormUpdateSchema, registrationFormPreviewSchema } = require('../validators/registration-form');
const {
  createEvent, listEvents, getEvent, getEventManagement, updateEvent, updateLandingPage, updateRegistrationForm, previewRegistrationForm, updateTickets, changeEventPublication, deleteEvent,
} = require('../controllers/events');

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

  router.patch('/:id/landing-page', json({ limit: '9mb' }), validateBody(landingPageUpdateSchema, { nested: true }), updateLandingPage);

  router.patch('/:id/registration-form', json({ limit: '1mb' }),
    validateBody(registrationFormUpdateSchema, { nested: true }), updateRegistrationForm);
  router.post('/:id/registration-form/preview', json({ limit: '3mb' }),
    validateBody(registrationFormPreviewSchema, { nested: true }), previewRegistrationForm);

  router.get('/:id/management', getEventManagement);
  router.get('/:id/participants', listParticipants);
  router.get('/:id/participants/export', exportParticipants);
  router.get('/:id/participants/:participantId', getParticipant);

  router.patch('/:id/tickets', parseEventBody, validateBody(updateTicketsSchema, { nested: true }), updateTickets);

  for (const action of ['publish', 'unpublish', 'close-registrations', 'cancel']) {
    router.post('/:id/' + action, parseEventBody, validateBody(publicationRevisionSchema), changeEventPublication(action));
  }

  router.route('/:id')
    .get(getEvent)
    .patch(parseEventBody, validateBody(updateEventSchema), updateEvent)
    .delete(parseEventBody, validateBody(publicationRevisionSchema.optional()), deleteEvent);

  return router;
}

module.exports = { eventRoutes };
