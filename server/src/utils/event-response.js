const eventSummaryFields = 'name slug category date startTime endTime timeZone eventMode venue status registrationsOpen registeredCount maxRegistrations banner logo updatedAt createdAt';

function eventPayload(event) {
  const { _id, __v: _version, ...details } = event;
  return { id: String(_id), ...details };
}

module.exports = { eventPayload, eventSummaryFields };
