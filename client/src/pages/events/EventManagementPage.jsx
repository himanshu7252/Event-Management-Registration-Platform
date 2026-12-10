import { ArrowLeft, Ban, CalendarDays, CircleAlert, ExternalLink, LoaderCircle, Ticket, Trash2, Users, WalletCards } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { WorkspaceError, WorkspaceLoading } from '../../components/common/WorkspaceStates.jsx';
import { EventStatus } from '../../components/events/EventList.jsx';
import EventNavigation from '../../components/events/EventNavigation.jsx';
import EventPublicationButtons from '../../components/events/EventPublicationButtons.jsx';
import { useAuth } from '../../context/auth-context.js';
import { useWorkspaceData } from '../../hooks/useWorkspaceData.js';
import '../../styles/event-management.css';

const registrationMessages = {
  open: 'Registrations are open.',
  draft: 'Publish this event when it’s ready to share.',
  closed: 'Registrations are closed.',
  cancelled: 'The public page is unavailable and existing registrations are retained.',
  scheduled: 'Registrations will open at the scheduled time.',
  ended: 'The registration window has ended.',
  'sold-out': 'All available seats are booked.',
  'no-tickets': 'Add a ticket category to make seats available.',
};

const actionMessages = {
  publish: 'Event published.',
  unpublish: 'Event unpublished.',
  'close-registrations': 'Registrations closed.',
  cancel: 'Event cancelled.',
};

const confirmations = {
  cancel: {
    title: 'Cancel event',
    message: 'This closes registrations and removes the public page. Existing bookings stay in your records.',
  },
  delete: {
    title: 'Delete draft',
    message: 'This permanently deletes the draft and its settings.',
  },
};

function number(value) {
  return value == null ? '—' : value.toLocaleString();
}

function Statistics({ event, stats }) {
  const metrics = [
    { label: 'Total registrations', value: stats.totalRegistrations, Icon: Users },
    { label: 'Remaining seats', value: stats.remainingSeats, Icon: Ticket },
    { label: 'Event limit', value: event.maxRegistrations, Icon: WalletCards },
  ];
  return (
    <dl className="management-metrics" aria-label="Registration statistics">
      {metrics.map(({ label, value, Icon }) => (
        <div className="card workspace-panel management-metric" key={label}>
          <dt><Icon size={19} aria-hidden="true" /> {label}</dt>
          <dd>{number(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function CategoryStatistics({ categories }) {
  return (
    <section className="card workspace-panel management-panel" aria-labelledby="management-tickets">
      <h2 id="management-tickets">Ticket categories</h2>
      {categories.length ? (
        <>
          <table className="management-table" aria-labelledby="management-tickets">
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col">Quantity</th>
                <th scope="col">Registered</th>
                <th scope="col">Seats left</th>
              </tr>
            </thead>
            <tbody>
              {categories.map(({ id, name, quantity, registrations, remainingSeats, archived }) => (
                <tr key={id}>
                  <th scope="row">{name}{archived && <small>Previous category</small>}</th>
                  <td>{number(quantity)}</td>
                  <td>{number(registrations)}</td>
                  <td>{number(remainingSeats)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="field-hint">Categories share the event limit.</p>
        </>
      ) : <p className="field-hint">Add ticket categories in Tickets &amp; capacity.</p>}
    </section>
  );
}

function ConfirmEventAction({ action, onDismiss, onConfirm }) {
  const dialog = useRef(null);
  const { title, message } = confirmations[action];

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog className="management-dialog" ref={dialog} onCancel={onDismiss}
      aria-labelledby="management-confirm-title" aria-describedby="management-confirm-text">
      <h2 id="management-confirm-title">{title}?</h2>
      <p id="management-confirm-text">{message}</p>
      <div className="management-buttons">
        <button type="button" className="btn eventflow-secondary" autoFocus onClick={onDismiss}>Keep event</button>
        <button type="button" className="btn management-danger management-danger-solid" onClick={onConfirm}>{title}</button>
      </div>
    </dialog>
  );
}

function EventActions({ event, stats, path, onUpdated, onReload }) {
  const { request } = useAuth();
  const navigate = useNavigate();
  const operation = useRef(null);
  const [pending, setPending] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [problem, setProblem] = useState(null);

  useEffect(() => () => operation.current?.abort(), []);

  async function runAction(action) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setConfirmation('');
    setPending(action);
    setProblem(null);

    try {
      const isDelete = action === 'delete';
      await request(isDelete ? path : path + '/' + action, {
        method: isDelete ? 'DELETE' : 'POST',
        data: { revision: event.revision ?? 0 },
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (isDelete) navigate('/dashboard/events', { replace: true, state: { deletedEvent: event.name } });
      else onUpdated(actionMessages[action]);
    } catch (error) {
      if (controller.signal.aborted) return;
      const response = error.response;
      setProblem({
        message: response?.data?.message || 'Couldn’t update the event. Try again.',
        fields: Object.values(response?.data?.errors ?? {}),
        conflict: response?.status === 409 || response?.status === 404,
      });
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setPending('');
    }
  }

  const published = event.status === 'published';
  const cancelled = event.status === 'cancelled';
  return (
    <section className="card workspace-panel management-panel" aria-labelledby="management-actions" aria-busy={Boolean(pending)}>
      <h2 id="management-actions">Event actions</h2>
      <p className="field-hint">{registrationMessages[stats.registrationStatus]}</p>
      {problem && (
        <div className="form-notice" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <div>
            {problem.message}
            {problem.fields.length > 0 && <ul>{problem.fields.map((field, index) => <li key={index}>{field}</li>)}</ul>}
            {problem.conflict && <button type="button" className="btn btn-link p-0 ms-2" onClick={onReload}>Reload event</button>}
          </div>
        </div>
      )}
      {!cancelled && (
        <div className="management-buttons">
          <EventPublicationButtons event={event} pending={pending} onAction={runAction} />
          {published && (
            <Link className="btn eventflow-secondary" to={'/event/' + encodeURIComponent(event.slug)} target="_blank" rel="noreferrer">
              View public page <ExternalLink size={16} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
      {!cancelled && (
        <div className="management-buttons management-restricted">
          <button type="button" className="btn management-danger" disabled={Boolean(pending)} onClick={() => setConfirmation('cancel')}>
            {pending === 'cancel' ? <LoaderCircle size={16} className="session-spinner" aria-hidden="true" />
              : <Ban size={16} aria-hidden="true" />} Cancel event
          </button>
          {stats.canDelete && (
            <button type="button" className="btn management-danger" disabled={Boolean(pending)} onClick={() => setConfirmation('delete')}>
              {pending === 'delete' ? <LoaderCircle size={16} className="session-spinner" aria-hidden="true" />
                : <Trash2 size={16} aria-hidden="true" />} Delete draft
            </button>
          )}
        </div>
      )}
      {confirmation && <ConfirmEventAction action={confirmation} onDismiss={() => setConfirmation('')}
        onConfirm={() => runAction(confirmation)} />}
    </section>
  );
}

export default function EventManagementPage() {
  const { eventId } = useParams();
  const path = '/events/' + encodeURIComponent(eventId);
  const { data, loading, error, reload } = useWorkspaceData(path + '/management');
  const [message, setMessage] = useState(null);
  const { event, stats } = data ?? {};
  const date = event && new Intl.DateTimeFormat(undefined, {
    dateStyle: 'long', timeStyle: 'short', timeZone: event.timeZone || 'UTC',
  }).format(new Date(event.startTime));

  function updated(text) {
    setMessage({ eventId, text });
    reload();
  }

  return (
    <div className="workspace-content dashboard-content">
      <Link className="auth-back" to="/dashboard/events"><ArrowLeft size={16} aria-hidden="true" /> Back to events</Link>
      <header className="workspace-heading workspace-heading-action">
        <div>
          <h1>{event?.name || 'Event overview'}</h1>
          {event && <p className="management-date"><CalendarDays size={17} aria-hidden="true" />
            <time dateTime={event.startTime}>{date}</time>
          </p>}
        </div>
        {event && <EventStatus status={event.status} />}
      </header>
      {event && <EventNavigation eventId={event.id} />}
      {message?.eventId === eventId && <p className="event-success" role="status">{message.text}</p>}
      {loading && <WorkspaceLoading>Loading event overview…</WorkspaceLoading>}
      {error && ([400, 404].includes(error.response?.status)
        ? <WorkspaceError message="This event is unavailable." />
        : <WorkspaceError message="Couldn’t load the event overview." onRetry={reload} />)}
      {event && (
        <>
          <Statistics event={event} stats={stats} />
          <div className="management-grid">
            <CategoryStatistics categories={stats.categories} />
            <EventActions key={event.id} event={event} stats={stats} path={path} onUpdated={updated}
              onReload={() => { setMessage(null); reload(); }} />
          </div>
        </>
      )}
    </div>
  );
}
