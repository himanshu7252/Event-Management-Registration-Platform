const { randomBytes } = require('node:crypto');
const Event = require('../models/event');
const Registration = require('../models/registration');
const { countEventRegistrations, reservedSeats, eventRegistrationStats } = require('../services/event-registrations');
const { eventDetailsErrors } = require('../validators/events');
const { publicationErrors } = require('../validators/publication');
const { validateRegistrationAnswers } = require('../validators/registration-form');

const { eventPayload, eventSummaryFields } = require('../utils/event-response');

function ownership(request) {
  return { _id: request.params.id, organizationId: request.user.id };
}

function missingEvent(response) {
  return response.status(404).json({ message: 'Event not found.' });
}

function invalidEventDetails(response, errors) {
  return response.status(400).json({ message: 'Check the submitted fields.', errors });
}

function changedEvent(response) {
  return response.status(409).json({ message: 'This event changed while you were editing it. Refresh and try again.' });
}

function slugBase(name) {
  return name.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 100).replace(/-$/, '') || 'event';
}

async function createEvent(request, response) {
  const details = request.body;
  const errors = eventDetailsErrors(details);
  if (Object.keys(errors).length) return invalidEventDetails(response, errors);

  const base = slugBase(details.name);
  let slug = base;
  // The unique index decides which concurrent creation gets the base slug.
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const event = await Event.create({ ...details, slug, organizationId: request.user.id });
      return response.location(`/api/events/${event.id}`).status(201).json({ event: eventPayload(event.toObject()) });
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.slug) throw error;
      slug = `${base}-${randomBytes(6).toString('hex')}`;
    }
  }

  return response.status(409).json({ message: 'A unique event link could not be generated. Try again.' });
}

async function listEvents(request, response) {
  const events = await Event.find({ organizationId: request.user.id }).select(eventSummaryFields)
    .sort({ startTime: 1, _id: 1 }).lean();
  return response.json({ events: events.map(eventPayload) });
}

async function getEvent(request, response) {
  const event = await Event.findOne(ownership(request)).lean();
  if (!event) return missingEvent(response);
  return response.json({ event: eventPayload(event) });
}

async function getEventManagement(request, response) {
  const event = await Event.findOne(ownership(request))
    .select(eventSummaryFields + ' organizationId ticketCategories registrationStartDate registrationEndDate __v').lean();
  if (!event) return missingEvent(response);

  const registrations = await countEventRegistrations(event);
  const { organizationId, ticketCategories, ...summary } = event;
  return response.json({ event: eventPayload(summary), stats: eventRegistrationStats(event, registrations) });
}

async function updateEvent(request, response) {
  const scope = ownership(request);
  const current = await Event.findOne(scope).lean();
  if (!current) return missingEvent(response);
  if (current.status === 'cancelled') {
    return response.status(409).json({ message: 'Cancelled events cannot be edited.' });
  }

  const { organizerDetails, contactInformation, ...patch } = request.body;
  const errors = eventDetailsErrors({ ...current, ...patch });
  if (Object.keys(errors).length) return invalidEventDetails(response, errors);

  for (const [group, details] of Object.entries({ organizerDetails, contactInformation })) {
    for (const [field, value] of Object.entries(details || {})) patch[`${group}.${field}`] = value;
  }

  return saveEventConfiguration(response, scope, current, patch);
}

async function saveEventConfiguration(response, scope, event, settings) {
  const updated = await Event.findOneAndUpdate(
    { ...scope, status: event.status, __v: event.__v ?? { $exists: false } },
    { $set: settings, $inc: { __v: 1 } },
    { returnDocument: 'after', runValidators: true },
  ).lean();

  if (!updated) return changedEvent(response);
  return response.json({ event: eventPayload(updated) });
}

async function updateEventConfiguration(request, response, settings) {
  const scope = ownership(request);
  const event = await Event.findOne(scope).select('status __v').lean();
  if (!event) return missingEvent(response);
  if (event.status === 'cancelled') {
    return response.status(409).json({ message: 'Cancelled events cannot be edited.' });
  }
  if (request.body.revision !== (event.__v ?? 0)) return changedEvent(response);

  return saveEventConfiguration(response, scope, event, settings);
}

function updateLandingPage(request, response) {
  const { revision: _revision, theme, ...content } = request.body;
  const settings = Object.fromEntries([
    ...Object.entries(content).map(([field, value]) => ['landingPage.' + field, value]),
    ...Object.entries(theme || {}).map(([field, value]) => ['landingPage.theme.' + field, value]),
  ]);
  return updateEventConfiguration(request, response, settings);
}

function updateRegistrationForm(request, response) {
  return updateEventConfiguration(request, response, { formFields: request.body.formFields });
}

async function previewRegistrationForm(request, response) {
  const event = await Event.findOne(ownership(request)).select('formFields').lean();
  if (!event) return missingEvent(response);

  const { formFields, ...submission } = request.body;
  const { errors } = validateRegistrationAnswers(formFields ?? event.formFields ?? [], submission);
  if (Object.keys(errors).length) return invalidEventDetails(response, errors);
  return response.status(204).end();
}

async function updateTickets(request, response) {
  const scope = ownership(request);
  const event = await Event.findOne(scope)
    .select('organizationId status __v registeredCount ticketCategories').lean();
  if (!event) return missingEvent(response);
  if (event.status === 'cancelled') {
    return response.status(409).json({ message: 'Cancelled events cannot be edited.' });
  }
  const { revision, ticketCategories, ...settings } = request.body;
  if (revision !== (event.__v ?? 0)) return changedEvent(response);

  const registrations = await countEventRegistrations(event);
  const { byCategory: booked, total: bookedTotal } = reservedSeats(event, registrations);
  const current = event.ticketCategories ?? [];

  const errors = {};
  if (settings.maxRegistrations < bookedTotal) {
    errors.maxRegistrations = 'Event capacity must cover the ' + bookedTotal + ' existing registrations.';
  }
  const ids = new Set(ticketCategories.map(({ id }) => id));
  if (current.some(({ id }) => booked.get(id) > 0 && !ids.has(id))) {
    errors.ticketCategories = 'Categories with existing registrations cannot be removed.';
  }
  const nextCategories = ticketCategories.map((category, index) => {
    const registeredCount = booked.get(category.id) ?? 0;
    if (category.quantity < registeredCount) {
      errors['ticketCategories.' + index + '.quantity'] = 'Quantity must cover the ' + registeredCount + ' existing registrations.';
    }
    return { ...category, registeredCount };
  });
  if (Object.keys(errors).length) {
    return response.status(409).json({ message: 'Check the ticket settings against existing registrations.', errors });
  }

  // Reject a booking that changed the counter after this request read the event.
  const bookingScope = { ...scope, registeredCount: event.registeredCount ?? { $exists: false } };
  return saveEventConfiguration(response, bookingScope, event, {
    ...settings, ticketCategories: nextCategories, registeredCount: bookedTotal,
  });
}

function changeEventPublication(action) {
  return async (request, response) => {
    const scope = ownership(request);
    const event = await Event.findOne(scope).lean();
    if (!event) return missingEvent(response);
    if (event.status === 'cancelled') {
      return response.status(409).json({ message: 'Cancelled events cannot change publication status.' });
    }
    if (request.body.revision !== (event.__v ?? 0)) return changedEvent(response);

    if (action === 'publish') {
      if (event.status === 'published') return response.json({ event: eventPayload(event) });
      const errors = publicationErrors(event);
      if (Object.keys(errors).length) {
        return response.status(400).json({ message: 'Complete the event setup before publishing.', errors });
      }
      return saveEventConfiguration(response, scope, event, { status: 'published', registrationsOpen: true });
    }

    if (action === 'cancel') {
      return saveEventConfiguration(response, scope, event, { status: 'cancelled', registrationsOpen: false });
    }

    if (action === 'unpublish') {
      if (event.status === 'draft' && !event.registrationsOpen) return response.json({ event: eventPayload(event) });
      return saveEventConfiguration(response, scope, event, { status: 'draft', registrationsOpen: false });
    }

    if (event.status !== 'published') {
      return response.status(409).json({ message: 'Publish the event before closing registrations.' });
    }
    if (!event.registrationsOpen) return response.json({ event: eventPayload(event) });
    return saveEventConfiguration(response, scope, event, { registrationsOpen: false });
  };
}

async function deleteEvent(request, response) {
  const scope = ownership(request);
  const event = await Event.findOne(scope).select('status registeredCount __v').lean();
  if (!event) return missingEvent(response);
  if (request.body && request.body.revision !== (event.__v ?? 0)) return changedEvent(response);

  if (event.status !== 'draft' || event.registeredCount > 0
      || await Registration.exists({ eventId: scope._id, organizationId: scope.organizationId })) {
    return response.status(409).json({ message: 'Only drafts without registrations can be deleted.' });
  }

  const deleted = await Event.deleteOne({
    ...scope, status: 'draft', registeredCount: event.registeredCount ?? null, __v: event.__v ?? { $exists: false },
  });
  if (!deleted.deletedCount) return changedEvent(response);
  return response.status(204).end();
}

module.exports = {
  createEvent, listEvents, getEvent, getEventManagement, updateEvent, updateLandingPage, updateRegistrationForm, previewRegistrationForm, updateTickets, changeEventPublication, deleteEvent,
};
