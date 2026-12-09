const Event = require('../models/event');
const Registration = require('../models/registration');
const { eventPayload, eventSummaryFields } = require('../utils/event-response');

const overviewLimit = 5;

async function dashboardStats(request, response) {
  const ownership = { organizationId: request.user._id };
  const now = new Date();

  const [totalEvents, activeEvents, totalRegistrations, upcoming, past, registrations] = await Promise.all([
    Event.countDocuments(ownership),
    Event.countDocuments({ ...ownership, status: 'published', endTime: { $gt: now } }),
    Registration.countDocuments(ownership),
    Event.find({ ...ownership, status: { $ne: 'cancelled' }, endTime: { $gt: now } })
      .select(eventSummaryFields).sort({ startTime: 1, _id: 1 }).limit(overviewLimit).lean(),
    Event.find({ ...ownership, endTime: { $lte: now } })
      .select(eventSummaryFields).sort({ endTime: -1, _id: -1 }).limit(overviewLimit).lean(),
    Registration.find(ownership).select('eventId registrationId participantName participantEmail ticketCategoryName createdAt')
      .sort({ createdAt: -1, _id: -1 }).limit(overviewLimit).lean(),
  ]);

  const relatedEvents = registrations.length
    ? await Event.find({ ...ownership, _id: { $in: registrations.map(({ eventId }) => eventId) } }).select('name').lean()
    : [];
  const eventNames = new Map(relatedEvents.map(({ _id, name }) => [String(_id), name]));

  response.json({
    stats: { totalEvents, activeEvents, totalRegistrations },
    upcomingEvents: upcoming.map(eventPayload),
    pastEvents: past.map(eventPayload),
    recentRegistrations: registrations.map(({ _id, eventId, ...registration }) => {
      const name = eventNames.get(String(eventId));
      return { id: String(_id), ...registration, eventId: name ? String(eventId) : null, eventName: name ?? null };
    }),
  });
}

module.exports = { dashboardStats };
