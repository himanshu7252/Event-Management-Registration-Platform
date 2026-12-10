const { createHash, randomUUID } = require('node:crypto');
const Event = require('../models/event');
const Registration = require('../models/registration');
const { ticketAvailability } = require('../utils/ticket-availability');
const { validateRegistrationAnswers } = require('../validators/registration-form');

const availabilityMessages = {
  closed: 'Registrations are closed.',
  scheduled: 'Registration has not opened yet.',
  ended: 'The registration window has ended.',
  'no-tickets': 'Tickets are currently unavailable.',
  'sold-out': 'All available seats are booked.',
};

const nameLabels = new Set(['name', 'fullname', 'participantname', 'attendeename', 'yourname', 'studentname']);

class RegistrationError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

function participantSearchFields(fields, answers) {
  const values = new Map(answers.map(({ fieldId, value }) => [fieldId, value]));
  const name = fields.find(({ id, type, label }) => type === 'text' && values.has(id)
    && nameLabels.has(label.toLowerCase().replace(/[^a-z]/g, '')));
  const phone = fields.find(({ id, type }) => type === 'phone' && values.has(id));

  return {
    participantName: name && values.get(name.id).slice(0, 150).replace(/[\uD800-\uDBFF]$/, ''),
    participantPhone: phone && values.get(phone.id),
  };
}

function registrationReceipt(event, { registrationId, ticketCategoryName }) {
  return { registrationId, eventName: event.name, ticketCategoryName };
}

async function reserveSeat(event, category, session) {
  const now = new Date();
  const registeredCount = event.registeredCount ?? 0;
  const categoryCount = category.registeredCount ?? 0;

  // The counts and limits must still equal the values checked in this transaction.
  const reserved = await Event.updateOne({
    _id: event._id,
    __v: event.__v ?? { $exists: false },
    status: 'published',
    registrationsOpen: true,
    endTime: { $gt: now },
    maxRegistrations: event.maxRegistrations,
    registeredCount: event.registeredCount ?? null,
    ticketCategories: {
      $elemMatch: { id: category.id, quantity: category.quantity, registeredCount: category.registeredCount ?? null },
    },
    $and: [
      { $or: [{ registrationStartDate: null }, { registrationStartDate: { $lte: now } }] },
      { $or: [{ registrationEndDate: null }, { registrationEndDate: { $gt: now } }] },
    ],
  }, {
    $set: { registeredCount: registeredCount + 1, 'ticketCategories.$.registeredCount': categoryCount + 1 },
    $inc: { __v: 1 },
  }, { session });

  if (reserved.modifiedCount !== 1) {
    throw new RegistrationError(409, 'Registration availability changed. Review the event and try again.');
  }
}

async function registerParticipant(slug, submission) {
  const { ticketCategoryId, requestId } = submission;
  const fingerprint = requestId && createHash('sha256').update(JSON.stringify([
    ticketCategoryId, submission.participantEmail?.trim().toLowerCase(), submission.answers,
  ])).digest('hex');

  return Event.db.transaction(async (session) => {
    const event = await Event.findOne({ slug, status: 'published' }).session(session).lean();
    if (!event) throw new RegistrationError(404, 'Event not found.');

    if (requestId) {
      const saved = await Registration.findOne({ eventId: event._id, requestId })
        .select('registrationId ticketCategoryName +submissionFingerprint').session(session).lean();
      if (saved) {
        if (saved.submissionFingerprint !== fingerprint) {
          throw new RegistrationError(409, 'This request ID was already used for a different submission.');
        }
        return { replayed: true, registration: registrationReceipt(event, saved) };
      }
    }

    const availability = ticketAvailability(event);
    if (availability.status !== 'open') throw new RegistrationError(409, availabilityMessages[availability.status]);
    const category = event.ticketCategories.find(({ id }) => id === ticketCategoryId);
    if (!category) {
      throw new RegistrationError(400, 'Choose an available ticket category.', { ticketCategoryId: 'Choose a ticket category for this event.' });
    }
    if (availability.categories.find(({ id }) => id === ticketCategoryId).remainingSeats === 0) {
      throw new RegistrationError(409, 'This ticket category is sold out.', { ticketCategoryId: 'Choose a category with seats left.' });
    }

    const fields = event.formFields ?? [];
    const { errors, participantEmail, answers } = validateRegistrationAnswers(fields, submission);
    if (Object.keys(errors).length) throw new RegistrationError(400, 'Check the highlighted answers.', errors);

    await reserveSeat(event, category, session);
    const registration = new Registration({
      registrationId: 'EF-' + randomUUID(),
      ...(requestId && { requestId, submissionFingerprint: fingerprint }),
      eventId: event._id,
      organizationId: event.organizationId,
      ticketCategoryId,
      ticketCategoryName: category.name,
      participantEmail,
      ...participantSearchFields(fields, answers),
      answers,
      formSnapshot: fields,
    });
    await registration.save({ session });

    return { replayed: false, registration: registrationReceipt(event, registration) };
  }, { readPreference: 'primary', readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
}

module.exports = { RegistrationError, registerParticipant };
