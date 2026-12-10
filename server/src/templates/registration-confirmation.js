const { confirmationPath } = require('../utils/confirmation');

const htmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => htmlEntities[character]);
}

function registrationConfirmation({ registration, event, clientOrigin }) {
  const zone = event.timeZone || 'UTC';
  const date = new Intl.DateTimeFormat('en', {
    dateStyle: 'long', timeStyle: 'short', timeZone: zone,
  }).format(new Date(event.startTime));
  const link = new URL(confirmationPath(event.slug, registration.registrationId), clientOrigin).href;
  const greeting = registration.participantName ? 'Hi ' + registration.participantName + ',' : 'Hello,';
  const details = [
    ['Event', event.name],
    ['Date and time', date + ' (' + zone + ')'],
    ['Location', event.eventMode === 'online' ? 'Online event' : event.venue],
    ['Ticket category', registration.ticketCategoryName],
    ['Registration ID', registration.registrationId],
  ].filter(([, value]) => Boolean(value));

  const text = [
    greeting,
    'Your registration is confirmed. Keep this email for your records.',
    details.map(([label, value]) => label + '\n' + value).join('\n\n'),
    'View your confirmation\n' + link,
    'EventFlow',
  ].join('\n\n');

  const rows = details.map(([label, value]) => (
    '<tr><th scope="row" align="left" style="padding:9px 12px;color:#514870;font-size:14px;">' + escapeHtml(label) +
    '</th><td style="padding:9px 12px;color:#211a32;overflow-wrap:anywhere;">' + escapeHtml(value) + '</td></tr>'
  )).join('');

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;background:#f5f2fa;color:#211a32;font-family:Arial,sans-serif;">
  <div style="max-width:600px;margin:0 auto;padding:28px 16px;">
    <div style="border:1px solid #e1d8ef;border-top:5px solid #5439ad;border-radius:12px;background:#fff;padding:24px;">
      <p style="margin:0 0 16px;color:#5439ad;font-weight:bold;">EventFlow</p>
      <h1 style="margin:0 0 16px;font-size:25px;">Registration confirmed</h1>
      <p style="margin:0 0 8px;">${escapeHtml(greeting)}</p>
      <p style="margin:0 0 18px;line-height:1.55;">Your seat is reserved. Keep this email for your records.</p>
      <table style="width:100%;border-collapse:collapse;background:#f8f6fc;">${rows}</table>
      <p style="margin:22px 0 0;">
        <a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 16px;background:#5439ad;color:#fff;text-decoration:none;border-radius:6px;">View confirmation</a>
      </p>
    </div>
  </div>
</body>
</html>`;

  return {
    subject: 'Registration confirmed for ' + event.name.replace(/[\r\n]+/g, ' '),
    text,
    html,
  };
}

module.exports = { registrationConfirmation };
