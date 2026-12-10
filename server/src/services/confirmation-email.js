const nodemailer = require('nodemailer');
const Event = require('../models/event');
const Registration = require('../models/registration');
const { confirmationEventFields } = require('../utils/confirmation');
const { registrationConfirmation } = require('../templates/registration-confirmation');

function createSmtpTransport({ host, port, user, pass }) {
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user, pass },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
    dnsTimeout: 5000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
}

function createConfirmationEmailSender({ transporter, from, clientOrigin }) {
  return async (registrationId) => {
    // Only one worker or replay may claim the committed registration for delivery.
    const registration = await Registration.findOneAndUpdate({
      registrationId, emailStatus: 'pending', emailAttemptedAt: null,
    }, { $set: { emailAttemptedAt: new Date() } }, { returnDocument: 'after' })
      .select('eventId registrationId ticketCategoryName participantEmail participantName').lean();
    if (!registration) return;

    let emailStatus = 'failed';
    try {
      const event = await Event.findById(registration.eventId).select(confirmationEventFields).lean();
      if (event) {
        const delivery = await transporter.sendMail({
          from: { name: 'EventFlow', address: from },
          to: registration.participantEmail,
          ...registrationConfirmation({ registration, event, clientOrigin }),
        });
        if (delivery.accepted?.length > 0) emailStatus = 'sent';
      }
    } catch {
      console.error('Confirmation email delivery failed.');
    }

    await Registration.updateOne({ _id: registration._id, emailStatus: 'pending' }, { $set: { emailStatus } });
  };
}

module.exports = { createSmtpTransport, createConfirmationEmailSender };
