const confirmationEventFields = 'name slug startTime timeZone eventMode venue status';
const confirmationIdPattern = /^EF-[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;

function confirmationPath(slug, registrationId) {
  return '/event/' + encodeURIComponent(slug) + '/confirmation/' + encodeURIComponent(registrationId);
}

function confirmationReceipt(registration, event) {
  return {
    registrationId: registration.registrationId,
    ticketCategoryName: registration.ticketCategoryName,
    emailStatus: registration.emailStatus ?? 'pending',
    event: {
      name: event.name,
      slug: event.slug,
      startTime: event.startTime,
      timeZone: event.timeZone,
      eventMode: event.eventMode,
      ...(event.eventMode === 'offline' && { venue: event.venue }),
      status: event.status,
    },
  };
}

module.exports = { confirmationEventFields, confirmationIdPattern, confirmationPath, confirmationReceipt };
