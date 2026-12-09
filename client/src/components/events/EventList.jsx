import { ChevronRight, MapPin, Video } from 'lucide-react';
import { Link } from 'react-router-dom';

const statuses = { draft: 'Draft', published: 'Published', cancelled: 'Cancelled' };

function shortDate(value, timeZone) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone }).format(new Date(value));
}

function eventTime(value, timeZone) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(value));
}

export function EventStatus({ status }) {
  return <span className={`event-status event-status-${status}`}>{statuses[status] || status}</span>;
}

export default function EventList({ events, label }) {
  return (
    <ul className="card workspace-panel event-list" aria-label={label}>
      {events.map((event) => (
        <li className="event-row" key={event.id}>
          <time className="event-date" dateTime={event.startTime}>{shortDate(event.startTime, event.timeZone)}</time>
          <div className="event-row-details">
            <h3>{event.name}</h3>
            <p><time dateTime={event.startTime}>{eventTime(event.startTime, event.timeZone)}</time></p>
            <p>{event.eventMode === 'online' ? <Video size={15} aria-hidden="true" /> : <MapPin size={15} aria-hidden="true" />}
              <span>{event.eventMode === 'online' ? 'Online event' : event.venue}</span>
            </p>
          </div>
          <div className="event-row-meta">
            <EventStatus status={event.status} />
            <small>{event.registeredCount} {event.registeredCount === 1 ? 'registration' : 'registrations'}</small>
          </div>
          <Link className="btn eventflow-secondary event-row-open" to={`/dashboard/events/${event.id}/edit`}
            aria-label={`${event.status === 'cancelled' ? 'View' : 'Edit'} ${event.name}`}>
            {event.status === 'cancelled' ? 'View' : 'Edit'} <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
