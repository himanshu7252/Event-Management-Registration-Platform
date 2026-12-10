import { NavLink } from 'react-router-dom';

export default function EventNavigation({ eventId }) {
  const base = `/dashboard/events/${eventId}`;
  return (
    <nav className="event-settings-nav" aria-label="Event settings">
      <NavLink to={base} end>Overview</NavLink>
      <NavLink to={`${base}/edit`} end>Event details</NavLink>
      <NavLink to={`${base}/landing`} end>Landing page</NavLink>
      <NavLink to={`${base}/registration-form`} end>Registration form</NavLink>
      <NavLink to={`${base}/tickets`} end>Tickets &amp; capacity</NavLink>
      <NavLink to={`${base}/publishing`} end>Publishing</NavLink>
      <NavLink to={`${base}/participants`}>Participants</NavLink>
    </nav>
  );
}
