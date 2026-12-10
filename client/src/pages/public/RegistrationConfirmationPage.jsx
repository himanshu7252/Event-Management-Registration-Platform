import { ArrowLeft, CalendarDays, CheckCircle2, Mail, MapPin, Ticket } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import Brand from '../../components/common/Brand.jsx';
import { WorkspaceError, WorkspaceLoading } from '../../components/common/WorkspaceStates.jsx';
import '../../styles/public-event.css';
import '../../styles/registration-confirmation.css';

const mailMessages = {
  pending: 'Confirmation email delivery is pending.',
  sent: 'Confirmation email sent.',
  failed: 'The confirmation email could not be sent. Save this page or your registration ID.',
};

function Receipt({ confirmation }) {
  const { event, registrationId, ticketCategoryName, emailStatus } = confirmation;
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);

  const timeZone = event.timeZone || 'UTC';
  const date = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'long', timeStyle: 'short', timeZone,
  }).format(new Date(event.startTime));
  const eventPath = '/event/' + encodeURIComponent(event.slug);

  return (
    <section className="card workspace-panel confirmation-card" aria-labelledby="confirmation-title">
      <header className="confirmation-heading">
        <span className="confirmation-check"><CheckCircle2 size={26} aria-hidden="true" /></span>
        <h1 id="confirmation-title" tabIndex={-1} ref={heading}>Registration confirmed</h1>
        <p>{event.name}</p>
      </header>
      {event.status === 'cancelled' && (
        <p className="confirmation-cancelled">The organizer has cancelled this event.</p>
      )}
      <div className="confirmation-id">
        <span>Registration ID</span>
        <strong>{registrationId}</strong>
      </div>
      <dl className="confirmation-details">
        <div>
          <dt><Ticket size={17} aria-hidden="true" /> Ticket category</dt>
          <dd>{ticketCategoryName}</dd>
        </div>
        <div>
          <dt><CalendarDays size={17} aria-hidden="true" /> Date and time</dt>
          <dd><time dateTime={event.startTime}>{date}</time> <span>({timeZone})</span></dd>
        </div>
        {(event.eventMode === 'online' || event.venue) && (
          <div>
            <dt><MapPin size={17} aria-hidden="true" /> Location</dt>
            <dd>{event.eventMode === 'online' ? 'Online event' : event.venue}</dd>
          </div>
        )}
      </dl>
      <p className="confirmation-email" role="status"><Mail size={17} aria-hidden="true" />{mailMessages[emailStatus]}</p>
      <Link className="btn eventflow-secondary confirmation-back" to={event.status === 'published' ? eventPath : '/'}>
        <ArrowLeft size={17} aria-hidden="true" /> {event.status === 'published' ? 'Back to event' : 'Go to EventFlow'}
      </Link>
    </section>
  );
}

export default function RegistrationConfirmationPage() {
  const { slug, registrationId } = useParams();
  const path = '/public/events/' + encodeURIComponent(slug) + '/confirmation/' + encodeURIComponent(registrationId);
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const key = path + ':' + attempt;
  const latest = result?.key === key ? result : null;

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    let reads = 0;

    function load(receipt) {
      reads += 1;
      api.get(path, { signal: controller.signal })
        .then(({ data }) => {
          if (controller.signal.aborted) return;
          setResult({ key, receipt: data.confirmation });
          if (data.confirmation.emailStatus === 'pending' && reads < 8) {
            timer = setTimeout(() => load(data.confirmation), 2000);
          }
        })
        .catch((error) => {
          if (!controller.signal.aborted && (!receipt || error.response?.status === 404)) setResult({ key, error });
        });
    }

    load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, path]);

  const missing = latest?.error?.response?.status === 404;
  return (
    <div className="public-event confirmation-page">
      <header className="public-event-header">
        <div className="public-event-header-inner"><Brand /></div>
      </header>
      <main className="confirmation-main">
        {!latest && <WorkspaceLoading>Loading confirmation…</WorkspaceLoading>}
        {missing && (
          <section className="card workspace-panel public-event-unavailable">
            <h1>Confirmation unavailable</h1>
            <p>Check the confirmation link or contact the event organizer.</p>
            <Link className="btn eventflow-secondary" to="/">Go to EventFlow</Link>
          </section>
        )}
        {latest?.error && !missing && (
          <WorkspaceError message="Couldn’t load your confirmation." onRetry={() => setAttempt((current) => current + 1)} />
        )}
        {latest?.receipt && <Receipt confirmation={latest.receipt} />}
      </main>
    </div>
  );
}
