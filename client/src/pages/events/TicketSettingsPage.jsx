import { ArrowLeft, CircleAlert, LoaderCircle, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { WorkspaceError, WorkspaceLoading } from '../../components/common/WorkspaceStates.jsx';
import { EventStatus } from '../../components/events/EventList.jsx';
import EventNavigation from '../../components/events/EventNavigation.jsx';
import { useAuth } from '../../context/auth-context.js';
import { useWorkspaceData } from '../../hooks/useWorkspaceData.js';
import { categoryLimit, categoryNameLimit, ticketSettings, ticketSubmission } from '../../utils/ticket-settings.js';
import '../../styles/ticket-settings.css';

const statusMessages = {
  draft: 'Publish the event to accept registrations.',
  cancelled: 'This event is cancelled.',
  closed: 'Registrations are closed.',
  scheduled: 'Registrations will open at the scheduled time.',
  ended: 'The registration window has ended.',
  'no-tickets': 'Add a ticket category to make seats available.',
  'sold-out': 'All available seats are booked.',
  open: 'Registrations are open.',
};

function TicketField({ id, label, value, error, onChange, ...props }) {
  return (
    <div className="event-field">
      <label className="form-label" htmlFor={id}>{label}</label>
      <input id={id} className="form-control" value={value} aria-invalid={Boolean(error)}
        aria-describedby={error ? id + '-error' : undefined} onChange={(event) => onChange(event.target.value)} {...props} />
      {error && <small className="field-error" id={id + '-error'}>{error}</small>}
    </div>
  );
}

function SeatSummary({ event }) {
  const { ticketAvailability, maxRegistrations, registeredCount } = event;
  return (
    <section className="card workspace-panel ticket-summary" aria-labelledby="ticket-summary-title">
      <h2 id="ticket-summary-title">Saved capacity</h2>
      <dl className="ticket-totals">
        <div><dt>Event limit</dt><dd>{maxRegistrations ?? '—'}</dd></div>
        <div><dt>Booked</dt><dd>{registeredCount ?? 0}</dd></div>
        <div><dt>Remaining seats</dt><dd>{ticketAvailability?.remainingSeats ?? '—'}</dd></div>
      </dl>
      {ticketAvailability && <p className="field-hint">{statusMessages[ticketAvailability.status]}</p>}
    </section>
  );
}

function TicketCategory({ category, index, counts, errors, onChange, onRemove }) {
  const title = category.name.trim() || 'New ticket category';
  const field = 'ticketCategories.' + index;
  const id = 'ticket-category-' + index;
  const booked = counts.booked ?? 0;
  return (
    <fieldset className="ticket-category">
      <legend>{title}</legend>
      <div className="ticket-category-fields">
        <TicketField id={id + '-name'} label="Category name" value={category.name} maxLength={categoryNameLimit} required
          onChange={(name) => onChange({ name })} error={errors[field + '.name']} />
        <TicketField id={id + '-quantity'} label="Quantity" value={category.quantity} type="number" step={1} min={Math.max(1, booked)} required
          onChange={(quantity) => onChange({ quantity })} error={errors[field + '.quantity']} />
      </div>
      <div className="ticket-category-footer">
        <p id={id + '-counts'} className="field-hint">{booked} booked · {counts.remaining ?? 0} saved seats left</p>
        <button type="button" className="btn eventflow-secondary ticket-remove" aria-label={'Remove ' + title}
          aria-describedby={booked ? id + '-counts' : undefined} disabled={booked > 0} onClick={onRemove}>
          <Trash2 size={16} aria-hidden="true" /> Remove
        </button>
      </div>
    </fieldset>
  );
}

function TicketEditor({ event, path, onReload }) {
  const { request } = useAuth();
  const [saved, setSaved] = useState(event);
  const [settings, setSettings] = useState(() => ticketSettings(event));
  const [problem, setProblem] = useState(null);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const operation = useRef(null);
  const form = useRef(null);

  useEffect(() => () => operation.current?.abort(), []);
  useEffect(() => {
    if (problem) form.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [problem]);

  const dirty = JSON.stringify(settings) !== JSON.stringify(ticketSettings(saved));
  const cancelled = saved.status === 'cancelled';
  const errors = problem?.fields ?? {};
  const booked = new Map((saved.ticketCategories ?? []).map(({ id, registeredCount }) => [id, registeredCount]));
  const remaining = new Map(saved.ticketAvailability?.categories.map(({ id, remainingSeats }) => [id, remainingSeats]));

  function change(patch) {
    setSettings((previous) => ({ ...previous, ...patch }));
    setProblem(null);
    setMessage('');
  }

  function addCategory() {
    change({ ticketCategories: [...settings.ticketCategories, { id: crypto.randomUUID(), name: '', quantity: '1' }] });
  }

  async function save(submission) {
    submission.preventDefault();
    if (operation.current || !dirty || cancelled) return;
    const result = ticketSubmission(settings, saved);
    if (Object.keys(result.errors).length) {
      setProblem({ message: 'Check the highlighted settings and try again.', fields: result.errors });
      return;
    }

    const controller = new AbortController();
    operation.current = controller;
    setPending(true);
    setMessage('');
    setProblem(null);

    try {
      const { event: updated } = await request(path, {
        method: 'PATCH', data: result.payload, signal: controller.signal, timeout: 15000,
      });
      if (controller.signal.aborted) return;
      setSaved(updated);
      setSettings(ticketSettings(updated));
      setMessage('Ticket settings saved.');
    } catch (error) {
      if (controller.signal.aborted) return;
      const response = error.response;
      const fields = response?.data?.errors ?? {};
      const timedOut = error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT';
      let message = response?.data?.message || 'Couldn’t save ticket settings. Try again.';
      if (timedOut) {
        message = 'Saving took longer than expected. Reload the event to check the saved settings.';
      } else if (!response) {
        message = 'Couldn’t reach EventFlow. Check your connection and try again.';
      } else if (response.status === 503) {
        message = 'The API is temporarily unavailable. Try saving again in a moment.';
      }
      setProblem({
        message,
        fields,
        reload: timedOut || (response?.status === 409 && Object.keys(fields).length === 0),
      });
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return (
    <>
      <SeatSummary event={saved} />
      <form ref={form} className="ticket-settings" onSubmit={save} aria-busy={pending} noValidate>
        {problem && <div className="form-notice" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <div>{errors.ticketCategories || problem.message}
            {problem.reload && <button type="button" className="btn btn-link p-0 ms-2" onClick={onReload}>Reload event</button>}
          </div>
        </div>}
        <fieldset className="ticket-settings-grid" disabled={pending || cancelled}>
          <div className="ticket-settings">
            <section className="card workspace-panel ticket-panel" aria-labelledby="event-limit-title">
              <h2 id="event-limit-title">Event limit</h2>
              <TicketField id="event-capacity" label="Maximum registrations" value={settings.maxRegistrations}
                type="number" step={1} min={Math.max(1, saved.registeredCount ?? 0)} required
                onChange={(maxRegistrations) => change({ maxRegistrations })} error={errors.maxRegistrations} />
              <p className="field-hint">All ticket categories share this limit.</p>
            </section>
            <section className="card workspace-panel ticket-panel" aria-labelledby="registration-window-title">
              <h2 id="registration-window-title">Registration window</h2>
              <p className="field-hint">Times use {saved.timeZone || 'UTC'}. Either date can be left blank.</p>
              <TicketField id="registration-start" label="Registration opens" type="datetime-local" step="any"
                value={settings.registrationStartDate} onChange={(registrationStartDate) => change({ registrationStartDate })}
                error={errors.registrationStartDate} />
              <TicketField id="registration-end" label="Registration closes" type="datetime-local" step="any"
                value={settings.registrationEndDate} onChange={(registrationEndDate) => change({ registrationEndDate })}
                error={errors.registrationEndDate} />
            </section>
          </div>
          <section className="card workspace-panel ticket-panel" aria-labelledby="ticket-categories-title">
            <h2 id="ticket-categories-title">Ticket categories</h2>
            <p className="field-hint">All tickets are free.</p>
            {settings.ticketCategories.length === 0 && <p className="field-hint">Add a category and assign its ticket quantity.</p>}
            {settings.ticketCategories.map((category, index) => (
              <TicketCategory key={category.id} category={category} index={index}
                counts={{ booked: booked.get(category.id), remaining: remaining.get(category.id) }}
                errors={errors} onChange={(patch) =>
                  change({ ticketCategories: settings.ticketCategories.map((row) => row.id === category.id ? { ...row, ...patch } : row) })}
                onRemove={() => change({ ticketCategories: settings.ticketCategories.filter(({ id }) => id !== category.id) })} />
            ))}
            {!cancelled && <button type="button" className="btn eventflow-secondary ticket-add" onClick={addCategory}
              disabled={settings.ticketCategories.length >= categoryLimit}>
              <Plus size={17} aria-hidden="true" /> Add category
            </button>}
          </section>
        </fieldset>
        {!cancelled && <div className="ticket-save">
          <button type="submit" className="btn eventflow-button" disabled={pending || !dirty}>
            {pending ? <LoaderCircle className="session-spinner" size={17} aria-hidden="true" /> : <Save size={17} aria-hidden="true" />}
            {pending ? 'Saving…' : 'Save ticket settings'}
          </button>
          {message && <p className="event-success" role="status">{message}</p>}
        </div>}
      </form>
    </>
  );
}

export default function TicketSettingsPage() {
  const { eventId } = useParams();
  const path = '/events/' + encodeURIComponent(eventId);
  const { data, loading, error, reload } = useWorkspaceData(path);
  const event = data?.event;

  return (
    <div className="workspace-content dashboard-content">
      <Link className="auth-back" to="/dashboard/events"><ArrowLeft size={16} aria-hidden="true" /> Back to events</Link>
      <header className="workspace-heading workspace-heading-action">
        <div><h1>Tickets &amp; capacity</h1>{event && <p>{event.name}</p>}</div>
        {event && <EventStatus status={event.status} />}
      </header>
      {event && <EventNavigation eventId={event.id} />}
      {loading && <WorkspaceLoading layout="form">Loading ticket settings…</WorkspaceLoading>}
      {error && ([400, 404].includes(error.response?.status)
        ? <WorkspaceError message="This event is unavailable." />
        : <WorkspaceError message="Couldn’t load ticket settings." onRetry={reload} />)}
      {event && <TicketEditor key={event.id} event={event} path={path + '/tickets'} onReload={reload} />}
    </div>
  );
}
