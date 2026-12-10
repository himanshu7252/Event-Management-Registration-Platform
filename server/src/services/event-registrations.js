const Registration = require('../models/registration');
const { ticketAvailability } = require('../utils/ticket-availability');

function countEventRegistrations(event) {
  return Registration.aggregate([
    { $match: { eventId: event._id, organizationId: event.organizationId } },
    { $group: { _id: '$ticketCategoryId', name: { $first: '$ticketCategoryName' }, count: { $sum: 1 } } },
  ]);
}

function reservedSeats(event, registrations) {
  const byCategory = new Map(registrations.map(({ _id, count }) => [_id, count]));
  for (const { id, registeredCount } of event.ticketCategories ?? []) {
    // Use the higher count while reconciling older events with their registration records.
    byCategory.set(id, Math.max(registeredCount ?? 0, byCategory.get(id) ?? 0));
  }
  const total = Math.max(event.registeredCount ?? 0, [...byCategory.values()].reduce((sum, count) => sum + count, 0));
  return { byCategory, total };
}

function eventRegistrationStats(event, registrations) {
  const categories = event.ticketCategories ?? [];
  const actual = new Map(registrations.map(({ _id, count }) => [_id, count]));
  const reserved = reservedSeats(event, registrations);
  const availability = ticketAvailability({
    ...event,
    registeredCount: reserved.total,
    ticketCategories: categories.map((category) => ({ ...category, registeredCount: reserved.byCategory.get(category.id) })),
  });
  const seats = new Map(availability.categories.map(({ id, remainingSeats }) => [id, remainingSeats]));
  const active = new Set(categories.map(({ id }) => id));

  return {
    totalRegistrations: registrations.reduce((sum, { count }) => sum + count, 0),
    remainingSeats: availability.remainingSeats,
    registrationStatus: availability.status,
    canDelete: event.status === 'draft' && reserved.total === 0,
    categories: [
      ...categories.map(({ id, name, quantity }) => ({
        id, name, quantity, registrations: actual.get(id) ?? 0, remainingSeats: seats.get(id), archived: false,
      })),
      ...registrations.filter(({ _id }) => !active.has(_id)).map(({ _id, name, count }) => ({
        id: _id, name, quantity: null, registrations: count, remainingSeats: 0, archived: true,
      })),
    ],
  };
}

module.exports = { countEventRegistrations, reservedSeats, eventRegistrationStats };
