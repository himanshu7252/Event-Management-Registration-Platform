import { CalendarX2, Ticket } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import Brand from '../../components/common/Brand.jsx';
import { WorkspaceError, WorkspaceLoading } from '../../components/common/WorkspaceStates.jsx';
import LandingPageRenderer from '../../components/landing/LandingPageRenderer.jsx';
import DynamicFormRenderer from '../../components/registration/DynamicFormRenderer.jsx';
import { readFormFields } from '../../utils/registration-form.js';
import '../../styles/public-event.css';

function formatDate(instant, timeZone) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: timeZone || 'UTC',
  }).format(new Date(instant));
}

function registrationMessage(registration, zone) {
  switch (registration.status) {
    case 'open': return 'Online signup is currently unavailable.';
    case 'scheduled': return 'Registration opens ' + formatDate(registration.opensAt, zone) + ' (' + (zone || 'UTC') + ').';
    case 'ended': return 'The registration window has ended.';
    case 'sold-out': return 'All available seats are booked.';
    case 'no-tickets': return 'Tickets are currently unavailable.';
    default: return 'Registrations are closed.';
  }
}

function TicketOptions({ categories }) {
  if (!categories.length) return null;

  return (
    <fieldset className="public-tickets">
      <legend className="form-label">Ticket category <span className="field-optional">Required</span></legend>
      <div className="public-ticket-grid">
        {categories.map(({ id, name, remainingSeats }) => (
          <label className="public-ticket" key={id}>
            <input type="radio" className="form-check-input" name="ticketCategoryId"
              value={id} required disabled={remainingSeats === 0} />
            <span>
              <strong>{name}</strong>
              <small>{remainingSeats === 0 ? 'Sold out' : remainingSeats + (remainingSeats === 1 ? ' seat left' : ' seats left')}</small>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function PublicRegistration({ event }) {
  const { registration } = event;
  return (
    <section className="landing-section public-registration" aria-labelledby="public-registration-title">
      <div className="public-registration-heading">
        <div>
          <h2 id="public-registration-title">Registration</h2>
          <p>{registrationMessage(registration, event.timeZone)}</p>
        </div>
        <div className="public-seat-count">
          <Ticket size={19} aria-hidden="true" />
          {registration.remainingSeats} {registration.remainingSeats === 1 ? 'seat left' : 'seats left'}
        </div>
      </div>
      <DynamicFormRenderer fields={readFormFields(event)} disabled={registration.status !== 'open'}>
        <TicketOptions categories={registration.categories} />
      </DynamicFormRenderer>
    </section>
  );
}

export default function PublicEventPage() {
  const { slug } = useParams();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const key = slug + ':' + attempt;
  const current = result?.key === key ? result : null;
  const event = current?.event;

  useEffect(() => {
    const controller = new AbortController();
    api.get('/public/events/' + encodeURIComponent(slug), { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setResult({ key, event: data.event });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ key, error });
      });
    return () => controller.abort();
  }, [key, slug]);

  useEffect(() => {
    if (!event) return;
    const title = document.title;
    document.title = event.name + ' | EventFlow';
    return () => { document.title = title; };
  }, [event]);

  return (
    <div className="public-event">
      <header className="public-event-header">
        <div className="public-event-header-inner"><Brand /></div>
      </header>
      <main>
        {!current && <div className="public-event-message"><WorkspaceLoading>Loading event…</WorkspaceLoading></div>}
        {current?.error?.response?.status === 404 && (
          <div className="public-event-message">
            <section className="card workspace-panel public-event-unavailable">
              <CalendarX2 size={29} aria-hidden="true" />
              <h1>Event unavailable</h1>
              <p>Check the event link or contact the organizer.</p>
              <Link to="/" className="btn eventflow-secondary">Go to EventFlow</Link>
            </section>
          </div>
        )}
        {current?.error && current.error.response?.status !== 404 && (
          <div className="public-event-message">
            <WorkspaceError message="Couldn’t load the event." onRetry={() => setAttempt((value) => value + 1)} />
          </div>
        )}
        {event && (
          <LandingPageRenderer event={event}>
            <PublicRegistration event={event} />
          </LandingPageRenderer>
        )}
      </main>
    </div>
  );
}
