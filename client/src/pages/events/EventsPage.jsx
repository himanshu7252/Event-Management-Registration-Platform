import { CalendarDays, Plus } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { WorkspaceEmpty, WorkspaceError, WorkspaceLoading } from '../../components/common/WorkspaceStates.jsx';
import EventList from '../../components/events/EventList.jsx';
import { useWorkspaceData } from '../../hooks/useWorkspaceData.js';

export default function EventsPage() {
  const { state } = useLocation();
  const { data, loading, error, reload } = useWorkspaceData('/events');

  return (
    <div className="workspace-content dashboard-content">
      <header className="workspace-heading workspace-heading-action">
        <div><h1>Events</h1><p>View and edit the events in your organization.</p></div>
        <Link className="btn eventflow-button" to="/dashboard/events/new"><Plus size={19} aria-hidden="true" /> Create event</Link>
      </header>
      {state?.deletedEvent && <p className="event-success" role="status">Draft deleted. {state.deletedEvent}</p>}
      {loading && <WorkspaceLoading layout="list">Loading events…</WorkspaceLoading>}
      {error && <WorkspaceError message="Couldn’t load your events. Check your connection and try again." onRetry={reload} />}
      {data && (data.events.length ? <EventList events={data.events} label="Organization events" /> : (
        <WorkspaceEmpty icon={CalendarDays} title="No events yet">
          Your event drafts will appear here after you create them.
        </WorkspaceEmpty>
      ))}
    </div>
  );
}
