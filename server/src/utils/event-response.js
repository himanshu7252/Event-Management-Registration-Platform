const { ticketAvailability } = require('./ticket-availability');

const eventSummaryFields = 'name slug category date startTime endTime timeZone eventMode venue status registrationsOpen registeredCount maxRegistrations banner logo updatedAt createdAt';

function eventPayload(event) {
  const { _id, __v, ...details } = event;
  return {
    id: String(_id), ...details,
    ...(Number.isSafeInteger(__v) && { revision: __v }),
    ...(Array.isArray(details.ticketCategories) && { ticketAvailability: ticketAvailability(details) }),
  };
}

module.exports = { eventPayload, eventSummaryFields };
