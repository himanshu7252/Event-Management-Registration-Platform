export const fieldTypes = {
  text: { label: 'Short text', input: 'text', maxLength: 250, placeholder: true },
  textarea: { label: 'Long text', maxLength: 5000, placeholder: true },
  email: { label: 'Email', input: 'email', maxLength: 254, placeholder: true },
  phone: { label: 'Phone', input: 'tel', maxLength: 24, placeholder: true },
  number: { label: 'Number', input: 'number', placeholder: true },
  dropdown: { label: 'Dropdown', options: true, placeholder: true },
  radio: { label: 'Radio', options: true },
  checkbox: { label: 'Checkbox', options: true },
  date: { label: 'Date', input: 'date' },
};
export const formLimits = { fields: 40, label: 100, placeholder: 150, options: 30, option: 100 };

export function readFormFields(event) {
  return (event.formFields || []).map(({ id, label, type, required, placeholder, options }) => ({
    id, label, type, required: Boolean(required), placeholder: placeholder || '', options: options || [],
  }));
}

export function formConfiguration(fields) {
  return fields.map((field) => ({
    ...field,
    label: field.label.trim(),
    placeholder: field.placeholder.trim(),
    options: field.options.map((option) => option.trim()),
  }));
}

export function formConfigurationErrors(fields) {
  const errors = {};
  fields.forEach((field, index) => {
    const path = 'formFields.' + index;
    if (!field.label) errors[path + '.label'] = 'Enter a field label.';
    if (fieldTypes[field.type].options) {
      const distinct = new Set(field.options.map((option) => option.toLowerCase()));
      if (field.options.length === 0) errors[path + '.options'] = 'Add at least one option.';
      else if (field.options.some((option) => !option)) errors[path + '.options'] = 'Enter text for each option.';
      else if (distinct.size !== field.options.length) errors[path + '.options'] = 'Use a different label for each option.';
    }
  });
  return errors;
}
