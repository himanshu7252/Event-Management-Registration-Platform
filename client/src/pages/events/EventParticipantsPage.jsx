import { ArrowLeft, ChevronLeft, ChevronRight, Download, LoaderCircle, Search, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { WorkspaceEmpty, WorkspaceError, WorkspaceLoading } from '../../components/common/WorkspaceStates.jsx';
import EventNavigation from '../../components/events/EventNavigation.jsx';
import { useAuth } from '../../context/auth-context.js';
import { useWorkspaceData } from '../../hooks/useWorkspaceData.js';
import { emptyParticipantFilters, participantFilterParams } from '../../utils/participant-filters.js';
import '../../styles/participants.css';

const emailStatuses = { pending: 'Pending', sent: 'Sent', failed: 'Failed' };

function RegisteredAt({ value, timeZone }) {
  if (!value) return '—';
  const date = new Intl.DateTimeFormat(undefined, {
    timeZone, dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date(value));
  return <time dateTime={value}>{date}</time>;
}

function ParticipantFilters({ initial, categories, timeZone, onApply }) {
  const [filters, setFilters] = useState(initial);
  const [error, setError] = useState('');

  function change(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
    setError('');
  }

  function apply(event) {
    event.preventDefault();
    const result = participantFilterParams(filters, timeZone);
    if (result.error) return setError(result.error);
    setError('');
    onApply(filters, result.params.toString());
  }

  return (
    <form className="card workspace-panel participant-filters" onSubmit={apply} aria-label="Participant filters">
      <div className="participant-filter-fields">
        <div className="event-field participant-search">
          <label className="form-label" htmlFor="participant-search">Search participants</label>
          <input id="participant-search" type="search" className="form-control" placeholder="Name, email or phone"
            maxLength={120} value={filters.search} onChange={(event) => change('search', event.target.value)} />
        </div>
        <div className="event-field">
          <label className="form-label" htmlFor="participant-ticket">Ticket category</label>
          <select id="participant-ticket" className="form-select" value={filters.ticketCategoryId}
            onChange={(event) => change('ticketCategoryId', event.target.value)}>
            <option value="">All categories</option>
            {categories.map(({ id, name, archived }) => <option key={id} value={id}>
              {name}{archived ? ' (previous category)' : ''}
            </option>)}
          </select>
        </div>
        <div className="event-field">
          <label className="form-label" htmlFor="participant-from">Registered from</label>
          <input id="participant-from" type="date" className="form-control" value={filters.from}
            onChange={(event) => change('from', event.target.value)} />
        </div>
        <div className="event-field">
          <label className="form-label" htmlFor="participant-to">Registered through</label>
          <input id="participant-to" type="date" className="form-control" value={filters.to}
            onChange={(event) => change('to', event.target.value)} aria-invalid={Boolean(error)}
            aria-describedby={error ? 'participant-date-error' : undefined} />
        </div>
      </div>
      <p className="field-hint">Dates use the event timezone ({timeZone}).</p>
      {error && <p id="participant-date-error" className="field-error" role="alert">{error}</p>}
      <div className="participant-buttons">
        <button type="submit" className="btn eventflow-button"><Search size={16} aria-hidden="true" /> Apply filters</button>
        <button type="button" className="btn eventflow-secondary" onClick={() => {
          setFilters(emptyParticipantFilters);
          setError('');
          onApply(emptyParticipantFilters, '');
        }}>Clear filters</button>
      </div>
    </form>
  );
}

function ExportButton({ path, params, slug }) {
  const { request } = useAuth();
  const operation = useRef(null);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => () => operation.current?.abort(), []);

  async function download() {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setPending(true);
    setProblem('');
    try {
      const blob = await request(path + '/export?' + params, { responseType: 'blob', timeout: 60000, signal: controller.signal });
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = slug + '-participants.csv';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      if (!controller.signal.aborted) setProblem('Couldn’t export participants. Try again.');
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return (
    <div className="participants-export">
      <button type="button" className="btn eventflow-secondary" onClick={download} disabled={pending}>
        {pending ? <LoaderCircle size={16} className="session-spinner" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
        {pending ? 'Preparing CSV…' : 'Export CSV'}
      </button>
      {problem && <p role="alert" className="field-error">{problem}</p>}
    </div>
  );
}

function ParticipantList({ path, linkBase, timeZone, params, page, onPage }) {
  const query = new URLSearchParams(params);
  query.set('page', String(page));
  const { data, loading, error, reload } = useWorkspaceData(path + '?' + query);
  if (loading) return <WorkspaceLoading layout="list">Loading participants…</WorkspaceLoading>;
  if (error) return <WorkspaceError message="Couldn’t load participants." onRetry={reload} />;
  const { participants, pagination } = data;
  if (!participants.length) return <WorkspaceEmpty icon={Users}
    title={params ? 'No participants match these filters' : 'No participants yet'}>
    {params ? 'Try a different search or clear the filters.' : 'Registrations will appear here as attendees sign up.'}
  </WorkspaceEmpty>;

  const first = (pagination.page - 1) * pagination.limit + 1;
  return (
    <section className="card workspace-panel participant-results" aria-labelledby="participant-results-title">
      <div className="participant-results-heading">
        <h2 id="participant-results-title">Registrations</h2>
        <p className="field-hint">Showing {first}–{first + participants.length - 1} of {pagination.total}</p>
      </div>
      <table className="participant-table" aria-labelledby="participant-results-title">
        <thead>
          <tr><th scope="col">Participant</th><th scope="col">Ticket category</th><th scope="col">Registered</th><th scope="col">Details</th></tr>
        </thead>
        <tbody>
          {participants.map((participant) => (
            <tr key={participant.id}>
              <th scope="row">
                {participant.participantName || participant.participantEmail}
                {participant.participantName && <small>{participant.participantEmail}</small>}
              </th>
              <td>{participant.ticketCategoryName}</td>
              <td><RegisteredAt value={participant.createdAt} timeZone={timeZone} /></td>
              <td><Link className="btn eventflow-secondary participant-view"
                to={linkBase + '/' + participant.id} aria-label={'View ' + (participant.participantName || participant.participantEmail)}>
                View <ChevronRight size={16} aria-hidden="true" />
              </Link></td>
            </tr>
          ))}
        </tbody>
      </table>
      {pagination.totalPages > 1 && (
        <nav className="participant-buttons participant-pagination" aria-label="Participant pages">
          <button type="button" className="btn eventflow-secondary" disabled={pagination.page <= 1} onClick={() => onPage(pagination.page - 1)}>
            <ChevronLeft size={16} aria-hidden="true" /> Previous
          </button>
          <span>Page {pagination.page} of {pagination.totalPages}</span>
          <button type="button" className="btn eventflow-secondary" disabled={pagination.page >= pagination.totalPages}
            onClick={() => onPage(pagination.page + 1)}>
            Next <ChevronRight size={16} aria-hidden="true" />
          </button>
        </nav>
      )}
    </section>
  );
}

function AnswerValue({ value }) {
  if (Array.isArray(value) && value.length) {
    return <ul>{value.map((choice, index) => <li key={index}>{choice}</li>)}</ul>;
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value == null || value === '' || Array.isArray(value)) return <span className="field-hint">No answer</span>;
  return value;
}

function ParticipantDetails({ path, linkBase, timeZone }) {
  const { data, loading, error, reload } = useWorkspaceData(path);
  const participant = data?.participant;
  const options = new Map(participant?.formSnapshot?.map(({ id, label }) => [id, label]));
  const answers = new Map(participant?.answers?.map(({ fieldId, value }) => [fieldId, value]));
  for (const id of answers.keys()) if (!options.has(id)) options.set(id, id);
  return (
    <>
      <Link className="auth-back" to={linkBase}><ArrowLeft size={16} aria-hidden="true" /> Back to participants</Link>
      {loading && <WorkspaceLoading layout="form">Loading participant…</WorkspaceLoading>}
      {error && (error.response?.status === 404
        ? <WorkspaceError message="This participant is unavailable." />
        : <WorkspaceError message="Couldn’t load participant details." onRetry={reload} />)}
      {participant && (
        <div className="participant-detail-grid">
          <section className="card workspace-panel participant-results" aria-labelledby="participant-record-title">
            <h2 id="participant-record-title">Participant details</h2>
            <dl className="participant-details">
              <div><dt>Name</dt><dd>{participant.participantName || '—'}</dd></div>
              <div><dt>Email</dt><dd>{participant.participantEmail}</dd></div>
              <div><dt>Phone</dt><dd>{participant.participantPhone || '—'}</dd></div>
              <div><dt>Registration ID</dt><dd>{participant.registrationId}</dd></div>
              <div><dt>Ticket category</dt><dd>{participant.ticketCategoryName}</dd></div>
              <div><dt>Registered</dt><dd><RegisteredAt value={participant.createdAt} timeZone={timeZone} /></dd></div>
              <div><dt>Confirmation email</dt><dd>{emailStatuses[participant.emailStatus] || 'Pending'}</dd></div>
            </dl>
          </section>
          <section className="card workspace-panel participant-results" aria-labelledby="participant-answers-title">
            <h2 id="participant-answers-title">Registration answers</h2>
            {options.size > 0 ? (
              <dl className="participant-details participant-answers">
                {[...options].map(([id, label]) => <div key={id}>
                  <dt>{label}</dt><dd><AnswerValue value={answers.get(id)} /></dd>
                </div>)}
              </dl>
            ) : <p className="field-hint">This registration has no custom fields.</p>}
          </section>
        </div>
      )}
    </>
  );
}

function ParticipantWorkspace({ event, categories, apiPath, participantId }) {
  const [applied, setApplied] = useState({ filters: emptyParticipantFilters, params: '' });
  const [page, setPage] = useState(1);
  const timeZone = event.timeZone || 'UTC';
  const linkBase = '/dashboard/events/' + event.id + '/participants';

  if (participantId) {
    return <ParticipantDetails path={apiPath + '/' + encodeURIComponent(participantId)} linkBase={linkBase} timeZone={timeZone} />;
  }
  return (
    <>
      <div className="participant-tools">
        <ExportButton path={apiPath} params={applied.params} slug={event.slug} />
      </div>
      <ParticipantFilters initial={applied.filters} categories={categories} timeZone={timeZone} onApply={(filters, params) => {
        setApplied({ filters, params });
        setPage(1);
      }} />
      <ParticipantList path={apiPath} linkBase={linkBase} timeZone={timeZone} params={applied.params} page={page} onPage={setPage} />
    </>
  );
}

export default function EventParticipantsPage() {
  const { eventId, participantId } = useParams();
  const path = '/events/' + encodeURIComponent(eventId);
  const { data, loading, error, reload } = useWorkspaceData(path + '/management');
  const event = data?.event;
  return (
    <div className="workspace-content dashboard-content">
      <Link className="auth-back" to={event ? '/dashboard/events/' + event.id : '/dashboard/events'}>
        <ArrowLeft size={16} aria-hidden="true" /> {event ? 'Back to event overview' : 'Back to events'}
      </Link>
      <header className="workspace-heading">
        <h1>Participants</h1>
        {event && <p>{event.name}</p>}
      </header>
      {event && <EventNavigation eventId={event.id} />}
      {loading && <WorkspaceLoading>Loading event…</WorkspaceLoading>}
      {error && ([400, 404].includes(error.response?.status)
        ? <WorkspaceError message="This event is unavailable." />
        : <WorkspaceError message="Couldn’t load the event." onRetry={reload} />)}
      {event && <ParticipantWorkspace key={event.id} event={event} categories={data.stats.categories}
        apiPath={path + '/participants'} participantId={participantId} />}
    </div>
  );
}
