const { Router, json } = require('express');
const { validateBody } = require('../middleware/validate-body');
const { publicRegistrationSchema } = require('../validators/registration-form');
const { RegistrationError, registerParticipant } = require('../services/participant-registration');
const Event = require('../models/event');
const { ticketAvailability } = require('../utils/ticket-availability');

const publicDetails = 'slug name description date startTime endTime timeZone eventMode venue banner logo landingPage formFields contactInformation';
const availabilityDetails = 'status registrationsOpen maxRegistrations registeredCount registrationStartDate registrationEndDate ticketCategories';

async function getPublishedEvent(request, response) {
  const { slug } = request.params;
  const event = await Event.findOne({ slug, status: 'published' })
    .select(publicDetails + ' ' + availabilityDetails + ' -_id').lean();
  if (!event) return response.status(404).json({ message: 'Event not found.' });

  const {
    status: _status, registrationsOpen: _open, maxRegistrations: _capacity, registeredCount: _booked,
    registrationStartDate, registrationEndDate, ticketCategories, contactInformation, venue, ...details
  } = event;
  const availability = ticketAvailability(event);
  const seats = new Map(availability.categories.map(({ id, remainingSeats }) => [id, remainingSeats]));
  return response.json({
    event: {
      ...details,
      ...(event.eventMode === 'offline' && venue && { venue }),
      ...(event.landingPage?.sections?.some(({ type }) => type === 'contact') && { contactInformation }),
      registration: {
        status: availability.status,
        remainingSeats: availability.remainingSeats,
        opensAt: registrationStartDate ?? null,
        closesAt: registrationEndDate ?? null,
        categories: (ticketCategories ?? []).map(({ id, name }) => ({ id, name, remainingSeats: seats.get(id) })),
      },
    },
  });
}

async function registerForEvent(request, response) {
  try {
    const result = await registerParticipant(request.params.slug, request.body);
    return response.status(result.replayed ? 200 : 201).json({ registration: result.registration });
  } catch (error) {
    if (error instanceof RegistrationError) {
      return response.status(error.status).json({ message: error.message, ...(error.errors && { errors: error.errors }) });
    }
    if (error.code === 20 && error.codeName === 'IllegalOperation') {
      return response.status(503).json({ message: 'Registration is temporarily unavailable. Try again later.' });
    }
    throw error;
  }
}

function publicEventRoutes() {
  const router = Router();
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.param('slug', (_request, response, next, slug) => {
    if (slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return response.status(404).json({ message: 'Event not found.' });
    }
    return next();
  });
  router.get('/:slug', getPublishedEvent);
  router.post('/:slug/register', json({ limit: '2mb' }), validateBody(publicRegistrationSchema, { nested: true }), registerForEvent);
  return router;
}

module.exports = { publicEventRoutes };
