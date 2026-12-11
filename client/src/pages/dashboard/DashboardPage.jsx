import { Building2, CalendarCheck, CalendarDays, ChevronRight, Clock, Mail, Phone, Plus, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/auth-context.js';
import { useWorkspaceData } from '../../hooks/useWorkspaceData.js';
import { WorkspaceEmpty, WorkspaceError, WorkspaceLoading } from '../../components/common/WorkspaceStates.jsx';
import EventList from '../../components/events/EventList.jsx';

function Statistic({ icon: Icon, label, value }) {
  return (
    <article className="card workspace-panel dashboard-stat" aria-label={label}>
      <span className="profile-mark"><Icon size={21} aria-hidden="true" /></span>
      <dl><dt>{label}</dt><dd>{new Intl.NumberFormat().format(value)}</dd></dl>
    </article>
  );
}

function EventSection({ title, events, history = false }) {
  return (
    <section className="dashboard-section">
      <div className="dashboard-section-heading">
        <h2>{title}</h2>
        {!history && <Link className="workspace-text-link" to="/dashboard/events">All events <ChevronRight size={16} aria-hidden="true" /></Link>}
      </div>
      {events.length ? <EventList events={events} label={title} /> : (
        <WorkspaceEmpty icon={history ? Clock : CalendarDays} title={history ? 'No past events yet' : 'No upcoming events'}>
          {history ? 'Events appear here after they end.' : 'Create a draft to put your next event on the calendar.'}
        </WorkspaceEmpty>
      )}
    </section>
  );
}

function RecentRegistrations({ registrations }) {
  const format = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <section className="dashboard-section">
      <div className="dashboard-section-heading"><h2>Recent registrations</h2></div>
      {registrations.length ? (
        <ul className="card workspace-panel event-list" aria-label="Recent registrations">
          {registrations.map((registration) => (
            <li className="recent-row" key={registration.id}>
              <div>
                <strong>{registration.participantName || registration.participantEmail}</strong>
                <p>
                  {registration.eventId
                    ? <Link to={`/dashboard/events/${registration.eventId}/edit`}>{registration.eventName}</Link>
                    : 'Event unavailable'}
                  {' · '}{registration.ticketCategoryName}
                </p>
              </div>
              <time dateTime={registration.createdAt}>{format.format(new Date(registration.createdAt))}</time>
            </li>
          ))}
        </ul>
      ) : <WorkspaceEmpty icon={Users} title="No registrations yet">New registrations will appear here.</WorkspaceEmpty>}
    </section>
  );
}

function OrganizationProfile({ organization }) {
  return (
    <section className="card workspace-panel" aria-labelledby="organization-title">
      <div className="workspace-panel-heading">
        <span className="profile-mark"><Building2 size={23} aria-hidden="true" /></span>
        <h2 id="organization-title">Organization profile</h2>
      </div>
      {organization.description && <p className="workspace-description">{organization.description}</p>}
      <dl className="workspace-details">
        <div><dt><Mail size={16} aria-hidden="true" /> Email address</dt><dd>{organization.email}</dd></div>
        <div><dt><Phone size={16} aria-hidden="true" /> Phone number</dt><dd>{organization.phone}</dd></div>
      </dl>
    </section>
  );
}

export default function DashboardPage() {
  const { organization } = useAuth();
  const { data, loading, error, reload } = useWorkspaceData('/dashboard/stats');

  return (
    <div className="workspace-content dashboard-content">
      <header className="workspace-heading workspace-heading-action">
        <div><h1>Workspace overview</h1><p>Welcome, {organization.name}.</p></div>
        <Link className="btn eventflow-button" to="/dashboard/events/new"><Plus size={19} aria-hidden="true" /> Create event</Link>
      </header>
      {loading && <WorkspaceLoading layout="dashboard">Loading your dashboard…</WorkspaceLoading>}
      {error && <WorkspaceError message="Couldn’t load the dashboard. Check your connection and try again." onRetry={reload} />}
      {data && (
        <>
          <section className="dashboard-stats" aria-label="Event statistics">
            <Statistic icon={CalendarDays} label="Total events" value={data.stats.totalEvents} />
            <Statistic icon={CalendarCheck} label="Active events" value={data.stats.activeEvents} />
            <Statistic icon={Users} label="Total registrations" value={data.stats.totalRegistrations} />
          </section>
          <EventSection title="Upcoming events" events={data.upcomingEvents} />
          <EventSection title="Past events" events={data.pastEvents} history />
          <RecentRegistrations registrations={data.recentRegistrations} />
        </>
      )}
      <OrganizationProfile organization={organization} />
    </div>
  );
}
