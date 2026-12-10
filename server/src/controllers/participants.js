const Event = require('../models/event');
const Registration = require('../models/registration');
const { streamParticipantsCsv } = require('../services/participant-export');
const { participantListQuery, participantExportQuery } = require('../validators/participants');

const participantFields = 'registrationId participantName participantEmail participantPhone ticketCategoryId ticketCategoryName createdAt emailStatus';

function ownedEvent(request, fields = '') {
  return Event.findOne({ _id: request.params.id, organizationId: request.user.id })
    .select('organizationId ' + fields).lean();
}

function registrationScope(event) {
  return { eventId: event._id, organizationId: event.organizationId };
}

function missing(response) {
  return response.status(404).json({ message: 'Event or participant not found.' });
}

function invalidQuery(response, error) {
  const errors = Object.fromEntries(error.issues.map((issue) => [issue.path.join('.') || 'filters', issue.message]));
  return response.status(400).json({ message: 'Check the participant filters.', errors });
}

function participantFilter(event, { search, ticketCategoryId, from, before }) {
  const filter = registrationScope(event);
  if (ticketCategoryId) filter.ticketCategoryId = ticketCategoryId;
  if (from || before) {
    filter.createdAt = { ...(from && { $gte: new Date(from) }), ...(before && { $lt: new Date(before) }) };
  }
  if (search) {
    const literal = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const digits = search.replace(/\D/g, '');
    const phone = /^[\d ().+-]+$/.test(search) && digits.length > 0 && digits.length <= 15
      ? new RegExp(digits.split('').join('[ ().+-]*')) : literal;
    filter.$or = [{ participantName: literal }, { participantEmail: literal }, { participantPhone: phone }];
  }
  return filter;
}

function participantPayload({ _id, ...data }) {
  return { id: String(_id), ...data };
}

async function listParticipants(request, response) {
  const event = await ownedEvent(request);
  if (!event) return missing(response);

  const query = participantListQuery.safeParse(request.query);
  if (!query.success) return invalidQuery(response, query.error);

  const filter = participantFilter(event, query.data);
  const { limit } = query.data;
  const total = await Registration.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(query.data.page, totalPages);
  const participants = await Registration.find(filter).select(participantFields)
    .sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean();

  return response.json({
    participants: participants.map(participantPayload),
    pagination: { page, limit, total, totalPages },
  });
}

async function getParticipant(request, response) {
  const { participantId } = request.params;
  if (!/^[a-f\d]{24}$/i.test(participantId)) return missing(response);
  const event = await ownedEvent(request);
  if (!event) return missing(response);

  const registration = await Registration.findOne({ ...registrationScope(event), _id: participantId })
    .select(participantFields + ' answers formSnapshot').lean();

  if (!registration) return missing(response);
  return response.json({ participant: participantPayload(registration) });
}

async function exportParticipants(request, response) {
  const event = await ownedEvent(request, 'slug formFields');
  if (!event) return missing(response);
  const query = participantExportQuery.safeParse(request.query);
  if (!query.success) return invalidQuery(response, query.error);

  await streamParticipantsCsv(event, participantFilter(event, query.data), response);
}

module.exports = { listParticipants, getParticipant, exportParticipants };
