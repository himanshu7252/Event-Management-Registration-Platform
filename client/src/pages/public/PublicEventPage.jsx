import { CalendarX2, CheckCircle2, CircleAlert, Ticket } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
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
    case 'open': return 'Choose a free ticket and complete the form.';
    case 'scheduled': return 'Registration opens ' + formatDate(registration.opensAt, zone) + ' (' + (zone || 'UTC') + ').';
    case 'ended': return 'The registration window has ended.';
    case 'sold-out': return 'All available seats are booked.';
    case 'no-tickets': return 'Tickets are currently unavailable.';
    default: return 'Registrations are closed.';
  }
}

function TicketOptions({ categories, error }) {
  if (!categories.length) return null;

  return (
    <fieldset className="public-tickets" aria-describedby={error ? 'public-ticket-error' : undefined}>
      <legend className="form-label">Ticket category <span className="field-optional">Required</span></legend>
      <div className="public-ticket-grid">
        {categories.map(({ id, name, remainingSeats }) => (
          <label className="public-ticket" key={id}>
            <input type="radio" className="form-check-input" name="ticketCategoryId"
              value={id} required disabled={remainingSeats === 0}
              aria-invalid={Boolean(error)} aria-describedby={error ? 'public-ticket-error' : undefined} />
            <span>
              <strong>{name}</strong>
              <small>{remainingSeats === 0 ? 'Sold out' : remainingSeats + (remainingSeats === 1 ? ' seat left' : ' seats left')}</small>
            </span>
          </label>
        ))}
      </div>
      {error && <small className="field-error" id="public-ticket-error">{error}</small>}
    </fieldset>
  );
}

function RegistrationComplete({ registration }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);

  return (
    <section className="landing-section public-registration" aria-labelledby="public-registration-complete">
      <div className="public-receipt-heading">
        <CheckCircle2 size={24} aria-hidden="true" />
        <h2 id="public-registration-complete" ref={heading} tabIndex={-1}>Registration complete</h2>
      </div>
      <p>Your seat for {registration.eventName} is reserved.</p>
      <dl className="public-receipt">
        <div><dt>Registration ID</dt><dd>{registration.registrationId}</dd></div>
        <div><dt>Ticket category</dt><dd>{registration.ticketCategoryName}</dd></div>
      </dl>
    </section>
  );
}

function PublicRegistration({ event, onRefresh }) {
  const { registration } = event;
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const operation = useRef(null);
  const attempt = useRef(null);
  useEffect(() => () => operation.current?.abort(), []);

  async function register(answers, formData) {
    if (operation.current || registration.status !== 'open') return;

    const submission = { ...answers, ticketCategoryId: formData.get('ticketCategoryId') || '' };
    const signature = JSON.stringify(submission);
    if (attempt.current?.signature !== signature) {
      attempt.current = { signature, id: crypto.randomUUID() };
    }

    const controller = new AbortController();
    operation.current = controller;
    setPending(true);
    setProblem(null);

    try {
      const { data } = await api.post('/public/events/' + encodeURIComponent(event.slug) + '/register',
        { ...submission, requestId: attempt.current.id }, { signal: controller.signal, timeout: 15000 });
      if (!controller.signal.aborted) setReceipt(data.registration);
    } catch (error) {
      if (controller.signal.aborted) return;
      const response = error.response;
      const fields = response?.data?.errors ?? {};
      const message = response?.status < 500 && response.data?.message
        ? response.data.message : 'Couldn’t confirm your registration. Try the same answers again.';
      setProblem({ message, fields });
      if ([404, 409].includes(response?.status) || fields.answers) await onRefresh(controller.signal);
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  if (receipt) return <RegistrationComplete registration={receipt} />;

  const open = registration.status === 'open';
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
      {problem && <div className="form-notice public-registration-error" role="alert">
        <CircleAlert size={18} aria-hidden="true" />
        <span>{problem.fields.answers || problem.message}</span>
      </div>}
      <DynamicFormRenderer fields={readFormFields(event)} disabled={!open} pending={pending}
        errors={problem?.fields} onChange={() => setProblem(null)} onSubmit={open ? register : undefined}
        pendingLabel="Registering…">
        <TicketOptions categories={registration.categories} error={problem?.fields.ticketCategoryId} />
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

  const load = useCallback((signal, showErrors = false) => (
    api.get('/public/events/' + encodeURIComponent(slug), { signal })
      .then(({ data }) => {
        if (!signal.aborted) setResult({ key, event: data.event });
      })
      .catch((error) => {
        if (!signal.aborted && (showErrors || error.response?.status === 404)) setResult({ key, error });
      })
  ), [key, slug]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal, true);
    return () => controller.abort();
  }, [load]);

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
            <PublicRegistration key={event.slug} event={event} onRefresh={load} />
          </LandingPageRenderer>
        )}
      </main>
    </div>
  );
}
