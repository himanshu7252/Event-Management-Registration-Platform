import { ArrowLeft, CircleAlert, Copy, ExternalLink, Globe, LoaderCircle, Lock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { WorkspaceError, WorkspaceLoading } from '../../components/common/WorkspaceStates.jsx';
import { EventStatus } from '../../components/events/EventList.jsx';
import EventNavigation from '../../components/events/EventNavigation.jsx';
import { useAuth } from '../../context/auth-context.js';
import { useWorkspaceData } from '../../hooks/useWorkspaceData.js';
import '../../styles/event-publishing.css';

const successMessages = {
  publish: 'Event published.',
  unpublish: 'Event unpublished.',
  'close-registrations': 'Registrations closed.',
};

function PublicLink({ slug, published }) {
  const [message, setMessage] = useState('');
  const input = useRef(null);
  const path = '/event/' + encodeURIComponent(slug);
  const url = new URL(path, window.location.origin).toString();

  async function copyLink() {
    setMessage('');
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Link copied.');
    } catch {
      input.current?.focus();
      input.current?.select();
      setMessage('Link selected. Use your device’s copy command.');
    }
  }

  return (
    <section className="card workspace-panel publishing-panel" aria-labelledby="public-link-title">
      <h2 id="public-link-title">Public link</h2>
      {published ? (
        <>
          <div className="event-field">
            <label className="form-label" htmlFor="public-event-url">Event URL</label>
            <input id="public-event-url" className="form-control" type="url" value={url} readOnly ref={input} />
          </div>
          <div className="publishing-actions">
            <button type="button" className="btn eventflow-secondary" onClick={copyLink}>
              <Copy size={17} aria-hidden="true" /> Copy public URL
            </button>
            <Link className="btn eventflow-secondary" to={path} target="_blank" rel="noreferrer">
              Open public page <ExternalLink size={16} aria-hidden="true" />
            </Link>
          </div>
          {message && <p className="field-hint" role="status">{message}</p>}
        </>
      ) : <p className="field-hint">The link becomes available when the event is published.</p>}
    </section>
  );
}

function PublicationSettings({ event, path, onReload }) {
  const { request } = useAuth();
  const [saved, setSaved] = useState(event);
  const [pending, setPending] = useState('');
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState(null);
  const operation = useRef(null);

  useEffect(() => () => operation.current?.abort(), []);

  async function changePublication(action) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setPending(action);
    setMessage('');
    setProblem(null);

    try {
      const { event: updated } = await request(path + '/' + action, {
        method: 'POST', data: { revision: saved.revision ?? 0 }, signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setSaved(updated);
      setMessage(successMessages[action]);
    } catch (error) {
      if (controller.signal.aborted) return;
      const response = error.response;
      setProblem({
        message: response?.data?.message || 'Couldn’t update publishing settings. Try again.',
        fields: response?.data?.errors ?? {},
        conflict: response?.status === 409,
      });
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setPending('');
    }
  }

  const published = saved.status === 'published';
  const cancelled = saved.status === 'cancelled';
  const ticketSettingsNeeded = problem?.fields.ticketCategories || problem?.fields.maxRegistrations;
  const base = '/dashboard/events/' + saved.id;
  const action = published ? 'unpublish' : 'publish';
  const publicationLabel = published ? 'Unpublish event' : 'Publish event';

  return (
    <div className="publishing-settings">
      {problem && (
        <div className="form-notice" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <div>
            {problem.message}
            {Object.keys(problem.fields).length > 0 && (
              <>
                <ul>{Object.entries(problem.fields).map(([field, issue]) => <li key={field}>{issue}</li>)}</ul>
                <Link to={base + (ticketSettingsNeeded ? '/tickets' : '/edit')}>
                  {ticketSettingsNeeded ? 'Open ticket settings' : 'Open event details'}
                </Link>
              </>
            )}
            {problem.conflict && <button type="button" className="btn btn-link p-0 ms-2" onClick={onReload}>Reload event</button>}
          </div>
        </div>
      )}
      {message && <p className="event-success" role="status">{message}</p>}
      <div className="publishing-grid">
        <section className="card workspace-panel publishing-panel" aria-labelledby="publication-title" aria-busy={Boolean(pending)}>
          <div className="publishing-heading">
            <h2 id="publication-title">Event visibility</h2>
            <EventStatus status={saved.status} />
          </div>
          <p className="field-hint">
            {cancelled ? 'This event is cancelled.' : published
              ? 'Anyone with the public link can view this event.'
              : 'Publish the event to share its landing page.'}
          </p>
          {published && !saved.registrationsOpen && <p className="publishing-closed">
            <Lock size={16} aria-hidden="true" /> Registrations are closed.
          </p>}
          {!cancelled && (
            <div className="publishing-actions">
              <button type="button" className={'btn ' + (published ? 'eventflow-secondary' : 'eventflow-button')}
                disabled={Boolean(pending)} onClick={() => changePublication(action)}>
                {pending === action ? <LoaderCircle size={17} className="session-spinner" aria-hidden="true" />
                  : <Globe size={17} aria-hidden="true" />}
                {publicationLabel}
              </button>
              {published && saved.registrationsOpen && (
                <button type="button" className="btn eventflow-secondary" disabled={Boolean(pending)}
                  onClick={() => changePublication('close-registrations')}>
                  {pending === 'close-registrations' ? <LoaderCircle size={17} className="session-spinner" aria-hidden="true" />
                    : <Lock size={17} aria-hidden="true" />}
                  Close registrations
                </button>
              )}
            </div>
          )}
        </section>
        <PublicLink key={saved.status} slug={saved.slug} published={published} />
      </div>
    </div>
  );
}

export default function EventPublishingPage() {
  const { eventId } = useParams();
  const path = '/events/' + encodeURIComponent(eventId);
  const { data, loading, error, reload } = useWorkspaceData(path);
  const event = data?.event;

  return (
    <div className="workspace-content dashboard-content">
      <Link className="auth-back" to="/dashboard/events"><ArrowLeft size={16} aria-hidden="true" /> Back to events</Link>
      <header className="workspace-heading">
        <h1>Publishing</h1>
        {event && <p>{event.name}</p>}
      </header>
      {event && <EventNavigation eventId={event.id} />}
      {loading && <WorkspaceLoading>Loading publishing settings…</WorkspaceLoading>}
      {error && ([400, 404].includes(error.response?.status)
        ? <WorkspaceError message="This event is unavailable." />
        : <WorkspaceError message="Couldn’t load publishing settings." onRetry={reload} />)}
      {event && <PublicationSettings key={event.id} event={event} path={path} onReload={reload} />}
    </div>
  );
}
