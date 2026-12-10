const { Router } = require('express');
const Event = require('../models/event');
const { ticketAvailability } = require('../utils/ticket-availability');

const publicDetails = 'slug name description date startTime endTime timeZone eventMode venue banner logo landingPage formFields contactInformation';
const availabilityDetails = 'status registrationsOpen maxRegistrations registeredCount registrationStartDate registrationEndDate ticketCategories';

async function getPublishedEvent(request, response) {
  response.set('Cache-Control', 'no-store');
  const { slug } = request.params;
  if (slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return response.status(404).json({ message: 'Event not found.' });
  }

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

function publicEventRoutes() {
  const router = Router();
  router.get('/:slug', getPublishedEvent);
  return router;
}

module.exports = { publicEventRoutes };
