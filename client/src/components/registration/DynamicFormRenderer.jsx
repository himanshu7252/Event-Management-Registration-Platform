import { LoaderCircle } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { fieldTypes } from '../../utils/registration-form.js';
import '../../styles/dynamic-form.css';

const fieldName = (id) => 'answer.' + id;

function FieldLabel({ label, required }) {
  return <>{label}{required && <span className="field-optional">Required</span>}</>;
}

function ChoiceGroup({ field, input, options, label, error }) {
  return (
    <fieldset className="event-field dynamic-choices" aria-invalid={input['aria-invalid']}
      aria-describedby={input['aria-describedby']}>
      <legend className="form-label"><FieldLabel label={label} required={field.required} /></legend>
      {options.length === 0 && <span className="field-hint">Add options to preview this field.</span>}
      {options.map((option, index) => {
        const id = input.id + '-' + index;
        return (
          <div key={option} className="dynamic-choice">
            <input {...input} id={id} type={field.type} value={option} className="form-check-input"
              required={field.type === 'radio' && field.required} />
            <label htmlFor={id}>{option}</label>
          </div>
        );
      })}
      {error && <small className="field-error" id={input['aria-describedby']}>{error}</small>}
    </fieldset>
  );
}

function DynamicField({ field, error }) {
  const id = useId();
  const kind = fieldTypes[field.type];
  const label = field.label.trim() || kind.label;
  const options = [...new Set(field.options.map((option) => option.trim()).filter(Boolean))];
  const input = {
    id,
    name: fieldName(field.id),
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? id + '-error' : undefined,
    required: field.required,
  };

  if (field.type === 'radio' || field.type === 'checkbox') {
    return <ChoiceGroup field={field} input={input} options={options} label={label} error={error} />;
  }

  return (
    <div className="event-field">
      <label className="form-label" htmlFor={id}><FieldLabel label={label} required={field.required} /></label>
      {field.type === 'dropdown' ? (
        <select {...input} className="form-select" defaultValue="">
          <option value="" disabled={field.required}>{field.placeholder || 'Choose an option'}</option>
          {options.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      ) : field.type === 'textarea' ? (
        <textarea {...input} className="form-control" rows={3} placeholder={field.placeholder} maxLength={kind.maxLength} />
      ) : (
        <input {...input} type={kind.input} className="form-control" maxLength={kind.maxLength}
          placeholder={kind.placeholder ? field.placeholder : undefined} step={field.type === 'number' ? 'any' : undefined} />
      )}
      {error && <small className="field-error" id={input['aria-describedby']}>{error}</small>}
    </div>
  );
}

export default function DynamicFormRenderer({
  fields, onSubmit, onChange, errors = {}, pending = false, disabled = false, submitLabel = 'Register', pendingLabel = 'Checking…', children,
}) {
  const emailId = useId();
  const form = useRef(null);
  const emailError = errors.participantEmail;

  useEffect(() => {
    form.current?.querySelector(':is(input, select, textarea)[aria-invalid="true"]:not(:disabled)')?.focus();
  }, [errors, pending, disabled]);

  function submit(event) {
    event.preventDefault();
    if (pending || disabled || !onSubmit) return;
    const data = new FormData(event.currentTarget);
    const answers = [];
    for (const { id, type } of fields) {
      const name = fieldName(id);
      let value = type === 'checkbox' ? data.getAll(name) : data.get(name);
      if (type === 'number') {
        const input = event.currentTarget.elements.namedItem(name);
        if (input.validity.badInput) value = 'invalid number';
        else if (value) value = Number(value);
      }
      if (value !== null) answers.push({ fieldId: id, value });
    }
    onSubmit({ participantEmail: data.get('participantEmail'), answers }, data);
  }

  return (
    <form ref={form} className="dynamic-form" onSubmit={submit} onChange={onChange} noValidate aria-busy={pending}>
      <fieldset className="dynamic-form" disabled={pending || disabled}>
        {children}
        <div className="event-field">
          <label className="form-label" htmlFor={emailId}><FieldLabel label="Confirmation email" required /></label>
          <input id={emailId} name="participantEmail" type="email" autoComplete="email" className="form-control"
            required maxLength={254} aria-invalid={Boolean(emailError)} aria-describedby={emailError ? emailId + '-error' : undefined} />
          {emailError && <small className="field-error" id={emailId + '-error'}>{emailError}</small>}
        </div>
        {fields.map((field) => <DynamicField key={field.id + ':' + field.type} field={field} error={errors[fieldName(field.id)]} />)}
        {onSubmit && <button type="submit" className="btn eventflow-button dynamic-submit">
          {pending && <LoaderCircle size={16} className="session-spinner" aria-hidden="true" />}
          {pending ? pendingLabel : submitLabel}
        </button>}
      </fieldset>
    </form>
  );
}
