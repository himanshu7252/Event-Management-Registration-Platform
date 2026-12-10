const { once } = require('node:events');
const Registration = require('../models/registration');

const baseColumns = [
  ['Registration ID', 'registrationId'],
  ['Name', 'participantName'],
  ['Email', 'participantEmail'],
  ['Phone', 'participantPhone'],
  ['Ticket category', 'ticketCategoryName'],
  ['Registered at (UTC)', 'createdAt'],
  ['Email status', 'emailStatus'],
];

function csvCell(value) {
  let text = Array.isArray(value) ? JSON.stringify(value)
    : value instanceof Date ? value.toISOString() : String(value ?? '');
  // Quote separators and neutralize formula-like text even after leading whitespace or control characters.
  if (typeof value === 'string' && (/^[\t\r\n]/u.test(text) || /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(text))) {
    text = "'" + text;
  }
  return '"' + text.replace(/"/g, '""') + '"';
}

function csvLine(values) {
  return values.map(csvCell).join(',') + '\r\n';
}

function fieldKey(id, label) {
  return JSON.stringify([id, label]);
}

function addFields(registration, columns) {
  const labels = new Map((registration.formSnapshot ?? []).map(({ id, label }) => [id, label || id]));
  for (const { fieldId } of registration.answers ?? []) {
    if (!labels.has(fieldId)) labels.set(fieldId, fieldId);
  }
  for (const [id, label] of labels) columns.set(fieldKey(id, label), label);
}

function distinctHeaders(columns) {
  const fixed = baseColumns.map(([label]) => label);
  const key = (label) => csvCell(label).toLowerCase();
  const seen = new Set(fixed.map(key));
  const dynamic = [];
  for (const label of columns.values()) {
    let header = label;
    for (let suffix = 2; seen.has(key(header)); suffix++) header = label + ' (' + suffix + ')';
    seen.add(key(header));
    dynamic.push(header);
  }
  return [...fixed, ...dynamic];
}

function rows(filter, selection, session) {
  return Registration.find(filter).select(selection).sort({ createdAt: -1, _id: -1 }).session(session).lean().cursor();
}

async function writeRow(response, row, signal) {
  signal.throwIfAborted();
  if (!response.write(row)) await once(response, 'drain', { signal });
}

async function streamParticipantsCsv(event, filter, response) {
  const session = await Registration.db.startSession({ snapshot: true });
  const controller = new AbortController();
  const onClose = () => controller.abort();
  response.once('close', onClose);
  if (response.destroyed) onClose();

  try {
    const columns = new Map();
    addFields({ formSnapshot: event.formFields }, columns);

    // Both cursor passes see the same snapshot so new registrations cannot add fields after the header is written.
    for await (const registration of rows(filter, 'formSnapshot.id formSnapshot.label answers.fieldId', session)) {
      controller.signal.throwIfAborted();
      addFields(registration, columns);
    }

    const filename = (event.slug || 'event').replace(/[^a-z0-9-]/gi, '-') + '-participants.csv';
    response.attachment(filename).type('text/csv; charset=utf-8');
    await writeRow(response, '\ufeff' + csvLine(distinctHeaders(columns)), controller.signal);

    const fields = baseColumns.map(([, property]) => property);
    const keys = [...columns.keys()];
    for await (const registration of rows(filter, fields.join(' ') + ' formSnapshot.id formSnapshot.label answers', session)) {
      const answers = new Map();
      const labels = new Map((registration.formSnapshot ?? []).map(({ id, label }) => [id, label || id]));
      for (const { fieldId, value } of registration.answers ?? []) {
        answers.set(fieldKey(fieldId, labels.get(fieldId) || fieldId), value);
      }
      await writeRow(response, csvLine([
        ...fields.map((property) => registration[property]),
        ...keys.map((key) => answers.get(key)),
      ]), controller.signal);
    }
    response.end();
  } catch (error) {
    if (!controller.signal.aborted) throw error;
  } finally {
    response.off('close', onClose);
    await session.endSession();
  }
}

module.exports = { streamParticipantsCsv };
