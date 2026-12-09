import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, CircleAlert, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import Brand from '../../components/common/Brand.jsx';
import ImageField from '../../components/common/ImageField.jsx';
import { useAuth } from '../../context/auth-context.js';
import { authFormError, readAuthForm } from '../../utils/auth-form.js';

function AuthField({ label, name, error, hint, multiline = false, action, optional = false, ...props }) {
  const id = `auth-${name}`;
  const Control = multiline ? 'textarea' : 'input';
  const description = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');

  return (
    <div className="auth-field">
      <label className="form-label" htmlFor={id}>
        {label}{optional && <span className="field-optional">Optional</span>}
      </label>
      <div className={action ? 'password-control' : undefined}>
        <Control
          className="form-control"
          id={id}
          name={name}
          aria-invalid={Boolean(error)}
          aria-describedby={description || undefined}
          {...props}
        />
        {action}
      </div>
      {hint && <small className="field-hint" id={`${id}-hint`}>{hint}</small>}
      {error && <small className="field-error" id={`${id}-error`}>{error}</small>}
    </div>
  );
}

export default function AuthPage({ mode }) {
  const registering = mode === 'register';
  const { authenticate } = useAuth();
  const [notice, setNotice] = useState(null);
  const [pending, setPending] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [logoFile, setLogoFile] = useState(null);
  const [logoUrl, setLogoUrl] = useState('');
  const activeRequest = useRef(null);

  useEffect(() => () => activeRequest.current?.abort(), []);

  function focusInvalid(form, fields) {
    const field = Object.keys(fields)[0];
    form.elements.namedItem(field === 'logo' && logoFile ? 'logoImage' : field || '')?.focus();
  }

  async function submit(event) {
    event.preventDefault();
    if (activeRequest.current) return;
    const form = event.currentTarget;
    const { data, errors } = readAuthForm(form, registering, logoFile);
    setNotice(null);
    if (Object.keys(errors).length) {
      setNotice({ message: 'Check the highlighted fields and try again.', fields: errors });
      focusInvalid(form, errors);
      return;
    }

    const controller = new AbortController();
    activeRequest.current = controller;
    setPending(true);
    try {
      await authenticate(mode, data, controller.signal, logoFile);
    } catch (error) {
      if (!controller.signal.aborted) {
        const failure = authFormError(error);
        setNotice(failure);
      }
    } finally {
      activeRequest.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  function clearFieldError(event) {
    const name = event.target.name === 'logoImage' ? 'logo' : event.target.name;
    setNotice((current) => {
      if (!current?.fields[name]) return current;
      const fields = { ...current.fields };
      delete fields[name];
      return Object.keys(fields).length ? { ...current, fields } : null;
    });
  }

  const fields = notice?.fields || {};
  return (
    <main className="auth-page">
      <aside className="auth-sidebar">
        <Brand light />
        <div className="auth-sidebar-copy">
          <span className="auth-calendar"><CalendarDays size={30} aria-hidden="true" /></span>
          <h2>Your events, one workspace.</h2>
          <p>Sign in to manage events and registrations for your organization.</p>
        </div>
      </aside>

      <div className="auth-content">
        <Link className="auth-back" to="/"><ArrowLeft size={16} aria-hidden="true" /> Back to home</Link>
        <div className="auth-panel">
          <h1>{registering ? 'Create your account' : 'Welcome back'}</h1>
          <p className="auth-intro">{registering ? 'Set up your organization’s EventFlow workspace.' : 'Sign in to your organization’s workspace.'}</p>

          <form onSubmit={submit} onInput={clearFieldError} noValidate aria-busy={pending}>
            {notice && (
              <div className="form-notice" role="alert">
                <CircleAlert size={18} aria-hidden="true" />
                <span>{notice.message}</span>
              </div>
            )}

            <fieldset className="auth-fields" disabled={pending}>
              {registering && <AuthField label="Organization name" name="name" autoComplete="organization" maxLength={120} required error={fields.name} />}
              <AuthField label="Email address" name="email" type="email" autoComplete="email" maxLength={254} required error={fields.email} />
              {registering && <AuthField label="Phone number" name="phone" type="tel" autoComplete="tel" maxLength={24} required error={fields.phone} />}
              <AuthField
                label="Password"
                name="password"
                type={passwordVisible ? 'text' : 'password'}
                autoComplete={registering ? 'new-password' : 'current-password'}
                required
                hint={registering ? 'Use at least 10 characters.' : undefined}
                error={fields.password}
                action={
                  <button
                    type="button"
                    className="password-toggle"
                    aria-label={passwordVisible ? 'Hide password' : 'Show password'}
                    aria-controls="auth-password"
                    onClick={() => setPasswordVisible((visible) => !visible)}
                  >
                    {passwordVisible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
                  </button>
                }
              />
              {registering && <>
                <ImageField name="logo" label="Organization logo" urlLabel="Logo URL" file={logoFile} url={logoUrl}
                  onFileChange={(file) => { setLogoFile(file); if (file) setLogoUrl(''); }}
                  onUrlChange={setLogoUrl} error={fields.logo} />
                <AuthField label="Description" name="description" multiline rows={3} maxLength={1200} optional error={fields.description} />
              </>}
              <button className="btn eventflow-button auth-submit" type="submit">
                {pending ? (registering ? 'Creating account…' : 'Signing in…') : registering ? 'Create account' : 'Sign in'}
                {pending
                  ? <LoaderCircle className="session-spinner" size={18} aria-hidden="true" />
                  : <ArrowRight size={18} aria-hidden="true" />}
              </button>
            </fieldset>
          </form>

          <p className="auth-switch">
            {registering ? 'Already have an account?' : 'New to EventFlow?'}
            <Link to={registering ? '/login' : '/register'}>{registering ? 'Sign in' : 'Create an account'}</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
