import ImageField from '../common/ImageField.jsx';
import { colorLabels, hasLowContrast, headingLimit, landingFonts, renderTheme } from '../../utils/landing-appearance.js';

function AppearanceField({ name, label, error, hint, children }) {
  const id = 'landing-appearance-' + name;
  const description = [hint && id + '-hint', error && id + '-error'].filter(Boolean).join(' ');
  return (
    <div className="event-field">
      <label className="form-label" htmlFor={id}>{label}</label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': description || undefined })}
      {hint && <small className="field-hint" id={id + '-hint'}>{hint}</small>}
      {error && <small className="field-error" id={id + '-error'}>{error}</small>}
    </div>
  );
}

export default function LandingAppearance({ value, onChange, bannerFile, onBannerFileChange, errors }) {
  const colors = renderTheme(value.theme);
  function changeTheme(key, setting) {
    onChange({ theme: { ...value.theme, [key]: setting } });
  }

  return (
    <section className="card workspace-panel landing-appearance" aria-labelledby="landing-appearance-title">
      <h2 id="landing-appearance-title">Page appearance</h2>
      <div className="landing-appearance-colors">
        {Object.entries(colorLabels).map(([key, label]) => (
          <AppearanceField key={key} name={key} label={label} error={errors['theme.' + key]}>
            {(field) => (
              <div className="landing-color-input">
                <input type="color" aria-label={'Pick ' + label.toLowerCase()} value={colors[key]}
                  onChange={(event) => changeTheme(key, event.target.value)} />
                <input {...field} type="text" className="form-control" spellCheck={false} value={value.theme[key]}
                  maxLength={7} onChange={(event) => changeTheme(key, event.target.value)} />
              </div>
            )}
          </AppearanceField>
        ))}
      </div>
      {hasLowContrast(value.theme) && <p className="landing-contrast" role="status">
        Text may be hard to read. Choose colors with more contrast.
      </p>}
      <AppearanceField name="font" label="Font" error={errors['theme.font']}>
        {(field) => <select {...field} className="form-select" value={value.theme.font}
          onChange={(event) => changeTheme('font', event.target.value)}>
          {Object.entries(landingFonts).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
        </select>}
      </AppearanceField>
      <AppearanceField name="heading" label="Page heading" error={errors.heading} hint="Leave blank to use the hero heading or event name.">
        {(field) => <input {...field} className="form-control" value={value.heading} maxLength={headingLimit}
          onChange={(event) => onChange({ heading: event.target.value })} />}
      </AppearanceField>
      <AppearanceField name="description" label="Page description" error={errors.description}>
        {(field) => <textarea {...field} className="form-control" rows={3} value={value.description} maxLength={5000}
          onChange={(event) => onChange({ description: event.target.value })} />}
      </AppearanceField>
      <ImageField name="landingBanner" label="Landing page banner" urlLabel="Landing page banner URL"
        url={value.banner} file={bannerFile} error={errors.banner} onFileChange={onBannerFileChange}
        onUrlChange={(banner) => onChange({ banner })} />
      <AppearanceField name="highlights" label="Highlights"
        hint="One per line. Up to 12 highlights of 150 characters each."
        error={errors.highlights || Object.entries(errors).find(([key]) => key.startsWith('highlights.'))?.[1]}>
        {(field) => <textarea {...field} className="form-control" rows={3} value={value.highlights}
          onChange={(event) => onChange({ highlights: event.target.value })} />}
      </AppearanceField>
    </section>
  );
}
