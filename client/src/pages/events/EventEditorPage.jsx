import { ArrowLeft } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { WorkspaceError, WorkspaceLoading } from '../../components/common/WorkspaceStates.jsx';
import EventForm from '../../components/events/EventForm.jsx';
import { EventStatus } from '../../components/events/EventList.jsx';
import EventNavigation from '../../components/events/EventNavigation.jsx';
import { useAuth } from '../../context/auth-context.js';
import { useWorkspaceData } from '../../hooks/useWorkspaceData.js';

function EventsBackLink() {
  return <Link className="auth-back" to="/dashboard/events"><ArrowLeft size={16} aria-hidden="true" /> Back to events</Link>;
}

function NewEventPage() {
  const { organization, request } = useAuth();
  const navigate = useNavigate();

  async function create(payload, signal) {
    const { event } = await request('/events', { method: 'POST', data: payload, signal });
    if (!signal.aborted) {
      navigate(`/dashboard/events/${event.id}/edit`, { replace: true, state: { draftCreated: true } });
    }
    return event;
  }

  return (
    <div className="workspace-content dashboard-content">
      <EventsBackLink />
      <header className="workspace-heading"><h1>Create an event</h1><p>Enter the details for your event and save it as a draft.</p></header>
      <EventForm organization={organization} onSave={create} />
    </div>
  );
}

function EditEventPage({ eventId }) {
  const { state } = useLocation();
  const { organization, request } = useAuth();
  const path = `/events/${encodeURIComponent(eventId)}`;
  const { data, loading, error, reload } = useWorkspaceData(path);
  const event = data?.event;

  async function save(payload, signal) {
    const result = await request(path, { method: 'PATCH', data: payload, signal });
    return result.event;
  }

  return (
    <div className="workspace-content dashboard-content">
      <EventsBackLink />
      <header className="workspace-heading workspace-heading-action">
        <h1>{event?.status === 'cancelled' ? 'View event' : 'Edit event'}</h1>
        {event && <EventStatus status={event.status} />}
      </header>
      {event && <EventNavigation eventId={event.id} />}
      {loading && <WorkspaceLoading layout="form">Loading event details…</WorkspaceLoading>}
      {error && ([400, 404].includes(error.response?.status)
        ? <WorkspaceError message="This event is unavailable." />
        : <WorkspaceError message="Couldn’t load the event. Check your connection and try again." onRetry={reload} />)}
      {event && <EventForm key={event.id} organization={organization} event={event} onSave={save} onReload={reload}
        initialMessage={state?.draftCreated ? 'Event draft created.' : undefined} />}
    </div>
  );
}

export default function EventEditorPage() {
  const { eventId } = useParams();
  return eventId ? <EditEventPage key={eventId} eventId={eventId} /> : <NewEventPage />;
}
