import { ArrowLeft, CircleAlert, LoaderCircle, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { WorkspaceError, WorkspaceLoading } from '../../components/common/WorkspaceStates.jsx';
import { EventStatus } from '../../components/events/EventList.jsx';
import EventNavigation from '../../components/events/EventNavigation.jsx';
import DynamicFormRenderer from '../../components/registration/DynamicFormRenderer.jsx';
import RegistrationFieldEditor from '../../components/registration/RegistrationFieldEditor.jsx';
import { useAuth } from '../../context/auth-context.js';
import { useWorkspaceData } from '../../hooks/useWorkspaceData.js';
import { fieldTypes, formConfiguration, formConfigurationErrors, formLimits, readFormFields } from '../../utils/registration-form.js';
import '../../styles/registration-builder.css';

function Notice({ children }) {
  return (
    <div className="form-notice" role="alert">
      <CircleAlert size={18} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

function FormPreview({ fields, path, dirty, hasInvalidSettings }) {
  const { request } = useAuth();
  const [result, setResult] = useState(null);
  const operation = useRef(null);

  useEffect(() => () => operation.current?.abort(), [fields]);

  const current = result?.fields === fields ? result : null;

  async function testAnswers(submission) {
    if (operation.current && !operation.current.signal.aborted) return;
    if (hasInvalidSettings) {
      setResult({ fields, problem: 'Complete the field settings before testing your answers.' });
      return;
    }

    const controller = new AbortController();
    operation.current = controller;
    setResult({ fields, pending: true });

    try {
      await request(path + '/preview', {
        method: 'POST',
        data: { ...submission, ...(dirty && { formFields: formConfiguration(fields) }) },
        signal: controller.signal,
      });
      if (!controller.signal.aborted) setResult({ fields, success: true });
    } catch (error) {
      if (controller.signal.aborted) return;
      const data = error.response?.data;
      setResult({ fields, problem: data?.errors?.answers || data?.message || 'Couldn’t check these answers. Try again.',
        errors: data?.errors });
    } finally {
      if (operation.current === controller) operation.current = null;
    }
  }

  return (
    <section className="card workspace-panel registration-preview" aria-labelledby="registration-preview-title">
      <h2 id="registration-preview-title">Live preview</h2>
      <p className="field-hint">Test with sample answers. They’re never saved.</p>
      {current?.problem && <Notice>{current.problem}</Notice>}
      {current?.success && <p className="event-success" role="status">All answers passed validation.</p>}
      <DynamicFormRenderer fields={fields} onSubmit={testAnswers} onChange={() => setResult(null)}
        errors={current?.errors} pending={current?.pending} submitLabel="Test answers" />
    </section>
  );
}

function FieldList({ fields, selected, onSelect, onRemove }) {
  return (
    <ol className="registration-field-list" aria-label="Registration fields">
      <li className="registration-fixed-field"><strong>Confirmation email</strong><small>Always required</small></li>
      {fields.map((field) => {
        const kind = fieldTypes[field.type].label;
        const label = field.label.trim() || kind;
        return (
          <li key={field.id} className={selected === field.id ? 'registration-field-selected' : undefined}>
            <button type="button" className="registration-field-select" aria-pressed={selected === field.id}
              onClick={() => onSelect(field.id)}>
              <strong>{label}</strong><small>{kind} · {field.required ? 'Required' : 'Optional'}</small>
            </button>
            <button type="button" className="btn eventflow-secondary registration-remove" aria-label={'Remove field ' + label}
              onClick={() => onRemove(field.id)}>
              <Trash2 size={17} aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function RegistrationBuilder({ event, path, onReload }) {
  const { request } = useAuth();
  const [saved, setSaved] = useState(event);
  const [fields, setFields] = useState(() => readFormFields(event));
  const [selected, setSelected] = useState(() => event.formFields?.[0]?.id);
  const [newType, setNewType] = useState('text');
  const [problem, setProblem] = useState(null);
  const [savedMessage, setSavedMessage] = useState('');
  const [pending, setPending] = useState(false);
  const operation = useRef(null);

  useEffect(() => () => operation.current?.abort(), []);

  const position = fields.findIndex(({ id }) => id === selected);
  const config = formConfiguration(fields);
  const fieldErrors = formConfigurationErrors(config);
  const invalid = Object.keys(fieldErrors).length > 0;
  const dirty = JSON.stringify(config) !== JSON.stringify(readFormFields(saved));
  const readOnly = saved.status === 'cancelled';

  function changeFields(next) {
    setFields(next);
    setProblem(null);
    setSavedMessage('');
  }

  function addField() {
    const id = crypto.randomUUID();
    changeFields([...fields, { id, type: newType, label: '', required: false, placeholder: '', options: [] }]);
    setSelected(id);
  }

  function removeField(id) {
    const index = fields.findIndex((field) => field.id === id);
    const next = fields.filter((field) => field.id !== id);
    changeFields(next);
    if (id === selected) setSelected((next[index] || next[index - 1])?.id);
  }

  function showProblem(message, errors = {}, conflict = false) {
    const first = Object.keys(errors).map((field) => /^formFields\.(\d+)\./.exec(field)).find(Boolean);
    if (first && fields[first[1]]) setSelected(fields[first[1]].id);
    setProblem({ message, errors, conflict });
  }

  async function save(submission) {
    submission.preventDefault();
    if (operation.current || !dirty || readOnly) return;
    if (invalid) {
      showProblem('Check the highlighted fields and try again.', fieldErrors);
      return;
    }

    const controller = new AbortController();
    operation.current = controller;
    setProblem(null);
    setSavedMessage('');
    setPending(true);

    try {
      const { event: updated } = await request(path, {
        method: 'PATCH', data: { formFields: config, revision: saved.revision ?? 0 }, signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setSaved(updated);
      setFields(readFormFields(updated));
      setSavedMessage('Registration form saved.');
    } catch (error) {
      if (controller.signal.aborted) return;
      const response = error.response;
      showProblem(response?.data?.message || 'Couldn’t save the form. Try again.', response?.data?.errors, response?.status === 409);
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return (
    <div className="registration-builder">
      {readOnly ? <p className="event-read-only">This event is cancelled. Its saved form is available to preview.</p> : (
        <form className="registration-controls" onSubmit={save} noValidate aria-busy={pending}>
          {problem && <Notice>
            {problem.errors.formFields || problem.message}
            {problem.conflict && <button type="button" className="btn btn-link p-0 ms-2" onClick={onReload}>Reload event</button>}
          </Notice>}
          {savedMessage && <p className="event-success" role="status">{savedMessage}</p>}
          <fieldset className="registration-controls" disabled={pending}>
            <section className="card workspace-panel registration-editor" aria-labelledby="registration-fields-title">
              <h2 id="registration-fields-title">Registration fields</h2>
              <FieldList fields={fields} selected={selected} onSelect={setSelected} onRemove={removeField} />
              <div className="registration-add">
                <div className="event-field">
                  <label className="form-label" htmlFor="new-registration-field">New field type</label>
                  <select id="new-registration-field" className="form-select" value={newType} onChange={(entry) => setNewType(entry.target.value)}>
                    {Object.entries(fieldTypes).map(([key, kind]) => <option key={key} value={key}>{kind.label}</option>)}
                  </select>
                </div>
                <button type="button" className="btn eventflow-secondary" onClick={addField} disabled={fields.length >= formLimits.fields}>
                  <Plus size={17} aria-hidden="true" /> Add field
                </button>
              </div>
            </section>
            {position !== -1 && <RegistrationFieldEditor key={selected} field={fields[position]} index={position}
              errors={problem?.errors || {}} onChange={(patch) =>
                changeFields(fields.map((field) => field.id === selected ? { ...field, ...patch } : field))} />}
            <button type="submit" className="btn eventflow-button registration-save" disabled={!dirty}>
              {pending ? <LoaderCircle className="session-spinner" size={17} aria-hidden="true" /> : <Save size={17} aria-hidden="true" />}
              {pending ? 'Saving…' : 'Save registration form'}
            </button>
          </fieldset>
        </form>
      )}
      <FormPreview fields={fields} path={path} dirty={dirty} hasInvalidSettings={invalid} />
    </div>
  );
}

export default function RegistrationFormEditor() {
  const { eventId } = useParams();
  const path = '/events/' + encodeURIComponent(eventId);
  const { data, loading, error, reload } = useWorkspaceData(path);
  const event = data?.event;

  return (
    <div className="workspace-content dashboard-content">
      <Link className="auth-back" to="/dashboard/events"><ArrowLeft size={16} aria-hidden="true" /> Back to events</Link>
      <header className="workspace-heading workspace-heading-action">
        <div><h1>Registration form</h1>{event && <p>{event.name}</p>}</div>
        {event && <EventStatus status={event.status} />}
      </header>
      {event && <EventNavigation eventId={event.id} />}
      {loading && <WorkspaceLoading layout="form">Loading registration form…</WorkspaceLoading>}
      {error && ([400, 404].includes(error.response?.status)
        ? <WorkspaceError message="This event is unavailable." />
        : <WorkspaceError message="Couldn’t load the registration form." onRetry={reload} />)}
      {event && <RegistrationBuilder key={event.id} event={event} path={path + '/registration-form'} onReload={reload} />}
    </div>
  );
}
