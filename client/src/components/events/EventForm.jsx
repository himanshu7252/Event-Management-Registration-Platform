import { ArrowLeft, ArrowRight, CircleAlert, LoaderCircle, Save } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { uploadImage } from '../../api/uploads.js';
import { useAuth } from '../../context/auth-context.js';
import { eventFormError, eventFormValues, eventSteps, eventSubmission, timeZones } from '../../utils/event-form.js';
import { imageFileError } from '../../utils/images.js';
import ImageField from '../common/ImageField.jsx';

const eventImages = [
  { name: 'banner', label: 'Event banner', urlLabel: 'Banner URL', purpose: 'event-banner' },
  { name: 'logo', label: 'Event logo', urlLabel: 'Logo URL', purpose: 'event-logo' },
];

function EventField({ values, errors, onChange, name, label, wide = false, optional = false, control = 'input', children, ...props }) {
  const id = `event-${name}`;
  const Control = control;
  const error = errors[name];

  return (
    <div className={`event-field${wide ? ' event-field-wide' : ''}`}>
      <label className="form-label" htmlFor={id}>{label}{optional && <span className="field-optional">Optional</span>}</label>
      <Control
        id={id}
        name={name}
        value={values[name]}
        onChange={(event) => onChange(name, event.target.value)}
        className={control === 'select' ? 'form-select' : 'form-control'}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        {...props}
      >{children}</Control>
      {error && <small className="field-error" id={`${id}-error`}>{error}</small>}
    </div>
  );
}

function EventFields({ section, fieldProps, files, selectFile }) {
  if (section === 0) {
    return (
      <div className="event-field-grid">
        <EventField {...fieldProps} name="name" label="Event name" maxLength={150} required />
        <EventField {...fieldProps} name="category" label="Category" maxLength={100} placeholder="Workshop, conference, meetup…" required />
        <EventField {...fieldProps} name="description" label="Description" control="textarea" rows={5} maxLength={5000} wide required />
      </div>
    );
  }
  if (section === 1) {
    return (
      <div className="event-field-grid">
        <EventField {...fieldProps} name="timeZone" label="Time zone" list="event-timezones" maxLength={80} autoComplete="off" required />
        <datalist id="event-timezones">{timeZones.map((zone) => <option key={zone} value={zone} />)}</datalist>
        <EventField {...fieldProps} name="eventMode" label="Event format" control="select" required>
          <option value="offline">In person</option>
          <option value="online">Online</option>
        </EventField>
        <EventField {...fieldProps} name="startTime" label="Start date and time" type="datetime-local" step="any" required />
        <EventField {...fieldProps} name="endTime" label="End date and time" type="datetime-local" step="any" required />
        {fieldProps.values.eventMode === 'online'
          ? <EventField {...fieldProps} name="onlineMeetingUrl" label="Meeting URL" type="url" maxLength={1000} wide required />
          : <EventField {...fieldProps} name="venue" label="Venue" maxLength={300} wide required />}
      </div>
    );
  }
  return (
    <div className="event-field-grid">
      <EventField {...fieldProps} name="organizerName" label="Organizer name" maxLength={120} wide required />
      <EventField {...fieldProps} name="contactEmail" label="Contact email" type="email" maxLength={254} required />
      <EventField {...fieldProps} name="contactPhone" label="Contact phone" type="tel" maxLength={24} optional />
      <EventField {...fieldProps} name="organizerDescription" label="Organizer description" control="textarea" rows={3} maxLength={1000} wide optional />
      {eventImages.map(({ name, label, urlLabel }) => (
        <ImageField key={name} name={name} label={label} urlLabel={urlLabel}
          url={fieldProps.values[name]} file={files[name]} error={fieldProps.errors[name]}
          onFileChange={(file) => selectFile(name, file)} onUrlChange={(url) => fieldProps.onChange(name, url)} />
      ))}
    </div>
  );
}

export default function EventForm({ organization, event, initialMessage, onSave, onReload }) {
  const { request: sendRequest } = useAuth();
  const editing = Boolean(event);
  const readOnly = event?.status === 'cancelled';
  const [values, setValues] = useState(() => eventFormValues(organization, event));
  const [original, setOriginal] = useState(event);
  const [step, setStep] = useState(0);
  const [problem, setProblem] = useState(null);
  const [savedMessage, setSavedMessage] = useState(initialMessage);
  const [pending, setPending] = useState(false);
  const [files, setFiles] = useState({});
  const form = useRef(null);
  const lastStep = useRef(0);
  const request = useRef(null);

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (!editing && lastStep.current !== step) {
      lastStep.current = step;
      form.current?.querySelector('h2')?.focus();
    }
  }, [editing, step]);

  useEffect(() => {
    if (!problem) return;
    const name = Object.keys(problem.fields).find((key) => form.current?.elements.namedItem(key));
    if (name) form.current?.elements.namedItem(files[name] ? `${name}Image` : name)?.focus();
  }, [problem, files]);

  function update(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
    setSavedMessage(null);
    setProblem((current) => {
      if (!current?.fields[name]) return current;
      const fields = { ...current.fields };
      delete fields[name];
      return Object.keys(fields).length ? { ...current, fields } : null;
    });
  }

  function selectFile(name, file) {
    setFiles((current) => ({ ...current, [name]: file }));
    if (file) update(name, '');
  }

  function showProblem(nextProblem) {
    if (!editing) {
      const affectedStep = eventSteps.findIndex(({ fields }) => fields.some((field) => nextProblem.fields[field]));
      if (affectedStep !== -1) setStep(affectedStep);
    }
    setProblem(nextProblem);
  }

  async function submit(submission) {
    submission.preventDefault();
    if (request.current || readOnly) return;
    setProblem(null);
    setSavedMessage(null);

    const { errors, payload } = eventSubmission(values, original);
    for (const { name } of eventImages) {
      const error = imageFileError(files[name]);
      if (error) errors[name] = error;
    }
    if (!editing && step < eventSteps.length - 1) {
      const currentErrors = Object.fromEntries(Object.entries(errors).filter(([name]) => eventSteps[step].fields.includes(name)));
      if (Object.keys(currentErrors).length) showProblem({ message: 'Check the highlighted fields.', fields: currentErrors });
      else setStep((current) => current + 1);
      return;
    }
    if (Object.keys(errors).length) {
      showProblem({ message: 'Check the highlighted fields.', fields: errors });
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    let uploadingField;
    try {
      for (const { name, purpose } of eventImages) {
        if (!files[name]) continue;
        uploadingField = name;
        const url = await uploadImage(sendRequest, files[name], purpose, controller.signal);
        if (controller.signal.aborted) return;
        payload[name] = url;
        setValues((current) => ({ ...current, [name]: url }));
        setFiles((current) => ({ ...current, [name]: null }));
      }
      uploadingField = undefined;
      const saved = await onSave(payload, controller.signal);
      if (controller.signal.aborted || !editing) return;
      setOriginal(saved);
      setValues(eventFormValues(organization, saved));
      setSavedMessage('Event changes saved.');
    } catch (error) {
      if (controller.signal.aborted) return;
      if (uploadingField) {
        const detail = error.response?.data?.message || 'Couldn’t upload this image. Try again.';
        showProblem({ message: 'Check your event images and try again.', fields: { [uploadingField]: detail } });
      } else {
        showProblem(eventFormError(error));
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  const fieldProps = { values, errors: problem?.fields || {}, onChange: update };
  const savingLabel = Object.values(files).some(Boolean) ? 'Uploading images…' : 'Saving…';

  return (
    <form className="event-form" onSubmit={submit} ref={form} noValidate aria-busy={pending}>
      {!editing && <ol className="wizard-steps" aria-label="Creation steps">
        {eventSteps.map(({ title }, index) => (
          <li key={title} aria-current={index === step ? 'step' : undefined} className={index <= step ? 'wizard-step-reached' : undefined}>
            <span className="wizard-step-number">{index + 1}</span><span>{title}</span>
          </li>
        ))}
      </ol>}
      {problem && (
        <div className="form-notice" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <div>
            <span>{problem.message}</span>
            {problem.conflict && onReload && <button type="button" className="btn btn-link p-0 ms-2" onClick={onReload}>Reload event</button>}
          </div>
        </div>
      )}
      {savedMessage && <p className="event-success" role="status">{savedMessage}</p>}
      {readOnly && <p className="event-read-only">This cancelled event is available for review.</p>}
      <fieldset className="event-form-sections" disabled={pending || readOnly}>
        {(editing ? eventSteps : [eventSteps[step]]).map(({ title }, index) => (
          <section className="card workspace-panel event-form-panel" aria-labelledby={`event-section-${index}`} key={title}>
            <h2 id={`event-section-${index}`} tabIndex={editing ? undefined : -1}>{title}</h2>
            <EventFields section={editing ? index : step} fieldProps={fieldProps} files={files} selectFile={selectFile} />
          </section>
        ))}
        {!readOnly && (
          <div className="event-form-actions">
            {!editing && step > 0 && <button type="button" className="btn eventflow-secondary" onClick={() => {
              setProblem(null);
              setStep((current) => current - 1);
            }}><ArrowLeft size={17} aria-hidden="true" /> Back</button>}
            <button className="btn eventflow-button" type="submit">
              {pending ? <LoaderCircle size={18} className="session-spinner" aria-hidden="true" />
                : editing || step === eventSteps.length - 1 ? <Save size={17} aria-hidden="true" /> : null}
              {pending ? savingLabel : editing ? 'Save changes' : step === eventSteps.length - 1 ? 'Create draft' : 'Continue'}
              {!editing && step < eventSteps.length - 1 && <ArrowRight size={17} aria-hidden="true" />}
            </button>
          </div>
        )}
      </fieldset>
    </form>
  );
}
