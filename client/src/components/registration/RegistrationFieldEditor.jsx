import { Plus, Trash2 } from 'lucide-react';
import { useId } from 'react';
import { fieldTypes, formLimits } from '../../utils/registration-form.js';

function Setting({ id, label, error, children }) {
  return (
    <div className="event-field">
      <label className="form-label" htmlFor={id}>{label}</label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': error ? id + '-error' : undefined })}
      {error && <small className="field-error" id={id + '-error'}>{error}</small>}
    </div>
  );
}

export default function RegistrationFieldEditor({ field, index, errors, onChange }) {
  const id = useId();
  const type = fieldTypes[field.type];
  const path = 'formFields.' + index;
  const optionsError = errors[path + '.options'];
  return (
    <section className="card workspace-panel registration-editor" aria-labelledby={id + '-title'}>
      <h2 id={id + '-title'}>Field settings</h2>
      <Setting id={id + '-label'} label="Field label" error={errors[path + '.label']}>
        {(props) => <input {...props} className="form-control" value={field.label} maxLength={formLimits.label}
          required onChange={(event) => onChange({ label: event.target.value })} />}
      </Setting>
      <Setting id={id + '-type'} label="Field type" error={errors[path + '.type']}>
        {(props) => (
          <select {...props} className="form-select" value={field.type} onChange={(event) => {
            const nextType = event.target.value;
            onChange({
              type: nextType,
              options: fieldTypes[nextType].options ? field.options : [],
              placeholder: fieldTypes[nextType].placeholder ? field.placeholder : '',
            });
          }}>
            {Object.entries(fieldTypes).map(([key, kind]) => <option key={key} value={key}>{kind.label}</option>)}
          </select>
        )}
      </Setting>
      {type.placeholder && <Setting id={id + '-placeholder'} label="Placeholder" error={errors[path + '.placeholder']}>
        {(props) => <input {...props} className="form-control" value={field.placeholder} maxLength={formLimits.placeholder}
          onChange={(event) => onChange({ placeholder: event.target.value })} />}
      </Setting>}
      <div className="form-check registration-required">
        <input className="form-check-input" id={id + '-required'} type="checkbox" checked={field.required}
          onChange={(event) => onChange({ required: event.target.checked })} />
        <label className="form-check-label" htmlFor={id + '-required'}>Required field</label>
      </div>
      {type.options && (
        <fieldset className="registration-options" aria-describedby={optionsError ? id + '-options-error' : undefined}>
          <legend className="form-label">Options</legend>
          {optionsError && <small className="field-error" id={id + '-options-error'}>{optionsError}</small>}
          {field.options.map((option, position) => (
            <div className="registration-option" key={position}>
              <Setting id={id + '-option-' + position} label={'Option ' + (position + 1)} error={errors[path + '.options.' + position]}>
                {(props) => <input {...props} className="form-control" maxLength={formLimits.option} value={option}
                  onChange={(event) => onChange({ options: field.options.map((value, i) => i === position ? event.target.value : value) })} />}
              </Setting>
              <button type="button" className="btn eventflow-secondary registration-remove" aria-label={'Remove option ' + (position + 1)}
                onClick={() => onChange({ options: field.options.filter((_, i) => i !== position) })}>
                <Trash2 size={17} aria-hidden="true" />
              </button>
            </div>
          ))}
          <button type="button" className="btn eventflow-secondary registration-add-option" disabled={field.options.length >= formLimits.options}
            onClick={() => onChange({ options: [...field.options, ''] })}>
            <Plus size={16} aria-hidden="true" /> Add option
          </button>
        </fieldset>
      )}
    </section>
  );
}
