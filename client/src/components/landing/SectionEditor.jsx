import { Plus, Trash2 } from 'lucide-react';
import ImageField from '../common/ImageField.jsx';
import { itemLimit, sectionKinds } from '../../utils/landing-sections.js';

function SectionField({ id, label, value, onChange, error, multiline = false, ...props }) {
  const Control = multiline ? 'textarea' : 'input';
  return (
    <div className="event-field">
      <label className="form-label" htmlFor={id}>{label}</label>
      <Control id={id} className="form-control" value={value} onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} {...props} />
      {error && <small className="field-error" id={`${id}-error`}>{error}</small>}
    </div>
  );
}

export default function SectionEditor({ section, index, file, onChange, onFileChange, errors }) {
  const kind = sectionKinds[section.type];
  const path = `sections.${index}`;
  const id = `landing-${section.id}`;
  const itemTitle = section.type === 'faq' ? 'Question' : section.type === 'schedule' ? 'Time and session title' : 'Title';
  const itemDetail = section.type === 'faq' ? 'Answer' : 'Description';

  function changeItem(itemId, patch) {
    onChange({ items: section.items.map((item) => item.id === itemId ? { ...item, ...patch } : item) });
  }

  function addItem() {
    onChange({ items: [...section.items, { id: crypto.randomUUID(), title: '', description: '' }] });
  }

  return (
    <div className="card workspace-panel section-editor">
      <h3>{kind.label}</h3>
      <SectionField id={`${id}-heading`} label="Section heading" value={section.heading}
        onChange={(heading) => onChange({ heading })} error={errors[`${path}.heading`]} maxLength={150} required />
      <SectionField id={`${id}-description`} label="Section description" value={section.description}
        onChange={(description) => onChange({ description })} error={errors[`${path}.description`]} multiline rows={3} maxLength={5000} />
      <ImageField name={`${id}-image`} label="Section image" urlLabel="Section image URL" url={section.image} file={file}
        onUrlChange={(image) => onChange({ image })} onFileChange={onFileChange} error={errors[`${path}.image`]} />

      {section.items.length > 0 && (
        <div className="section-items">
          {section.items.map((item, position) => {
            const itemPath = `${path}.items.${position}`;
            return (
              <div className="section-item" key={item.id}>
                <div className="section-item-fields">
                  <SectionField id={`${id}-${item.id}-title`} label={itemTitle} value={item.title}
                    onChange={(title) => changeItem(item.id, { title })} error={errors[`${itemPath}.title`]} maxLength={150} required />
                  <SectionField id={`${id}-${item.id}-description`} label={itemDetail} value={item.description}
                    onChange={(description) => changeItem(item.id, { description })} error={errors[`${itemPath}.description`]}
                    multiline rows={2} maxLength={1500} />
                </div>
                <button type="button" className="btn eventflow-secondary section-icon-button"
                  aria-label={`Remove ${kind.item.toLowerCase()} ${item.title || position + 1}`}
                  onClick={() => onChange({ items: section.items.filter(({ id: itemId }) => itemId !== item.id) })}>
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
      <button type="button" className="btn eventflow-secondary section-add-item" disabled={section.items.length >= itemLimit} onClick={addItem}>
        <Plus size={17} aria-hidden="true" /> Add {kind.item.toLowerCase()}
      </button>
    </div>
  );
}
