function ticketAvailability(event, now = Date.now()) {
  const eventSeats = Math.max(0, event.maxRegistrations - (event.registeredCount ?? 0));
  const categories = (event.ticketCategories ?? []).map(({ id, quantity, registeredCount }) => ({
    id, remainingSeats: Math.max(0, Math.min(eventSeats, quantity - (registeredCount ?? 0))),
  }));
  const remainingSeats = categories.reduce(
    (total, category) => total + Math.min(eventSeats - total, category.remainingSeats), 0,
  );

  let status = 'open';
  if (event.status !== 'published') status = event.status === 'cancelled' ? 'cancelled' : 'draft';
  else if (!event.registrationsOpen) status = 'closed';
  else if (event.registrationEndDate && now >= new Date(event.registrationEndDate).getTime()) status = 'ended';
  else if (event.registrationStartDate && now < new Date(event.registrationStartDate).getTime()) status = 'scheduled';
  else if (categories.length === 0) status = 'no-tickets';
  else if (remainingSeats === 0) status = 'sold-out';

  return { status, remainingSeats, categories };
}

module.exports = { ticketAvailability };
