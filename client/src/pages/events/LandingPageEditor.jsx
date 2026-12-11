import { ArrowDown, ArrowLeft, ArrowUp, CircleAlert, LoaderCircle, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { uploadImage } from '../../api/uploads.js';
import { WorkspaceError, WorkspaceLoading } from '../../components/common/WorkspaceStates.jsx';
import { EventStatus } from '../../components/events/EventList.jsx';
import EventNavigation from '../../components/events/EventNavigation.jsx';
import LandingAppearance from '../../components/landing/LandingAppearance.jsx';
import LandingPreview from '../../components/landing/LandingPreview.jsx';
import SectionEditor from '../../components/landing/SectionEditor.jsx';
import { useAuth } from '../../context/auth-context.js';
import { useWorkspaceData } from '../../hooks/useWorkspaceData.js';
import { appearanceChanges, appearanceErrors, highlightLines, pageAppearance } from '../../utils/landing-appearance.js';
import { imageFileError, isHttpsImageUrl } from '../../utils/images.js';
import { eventSections, newSection, sectionErrors, sectionKinds, sectionLimit } from '../../utils/landing-sections.js';
import '../../styles/landing-page.css';

function SectionOrder({ sections, selected, onSelect, onMove, onRemove }) {
  if (!sections.length) return <p className="section-empty-note">Add a section to build your landing page.</p>;

  return (
    <ol className="section-order" aria-label="Section order">
      {sections.map((section, index) => {
        const label = section.heading.trim() || sectionKinds[section.type].label;
        return (
          <li key={section.id} className={selected === section.id ? 'section-order-selected' : undefined}>
            <button type="button" className="section-order-select" aria-pressed={selected === section.id} onClick={() => onSelect(section.id)}>
              <strong>{label}</strong>
              {label !== sectionKinds[section.type].label && <small>{sectionKinds[section.type].label}</small>}
            </button>
            <div className="section-order-actions">
              <button type="button" className="btn eventflow-secondary section-icon-button" aria-label={`Move ${label} up`}
                onClick={() => onMove(index, -1)} disabled={index === 0}><ArrowUp size={17} aria-hidden="true" /></button>
              <button type="button" className="btn eventflow-secondary section-icon-button" aria-label={`Move ${label} down`}
                onClick={() => onMove(index, 1)} disabled={index + 1 === sections.length}><ArrowDown size={17} aria-hidden="true" /></button>
              <button type="button" className="btn eventflow-secondary section-icon-button" aria-label={`Remove section ${label}`}
                onClick={() => onRemove(index)}><Trash2 size={17} aria-hidden="true" /></button>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function LandingBuilder({ event, path, onReload }) {
  const { request } = useAuth();
  const [saved, setSaved] = useState(event);
  const [appearance, setAppearance] = useState(() => pageAppearance(event.landingPage));
  const [bannerFile, setBannerFile] = useState(null);
  const [sections, setSections] = useState(() => eventSections(event));
  const [selected, setSelected] = useState(() => eventSections(event)[0]?.id);
  const [type, setType] = useState('hero');
  const [files, setFiles] = useState({});
  const [problem, setProblem] = useState(null);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const operation = useRef(null);

  useEffect(() => () => operation.current?.abort(), []);

  const index = sections.findIndex((section) => section.id === selected);
  const storedSections = eventSections(saved);
  const hasSectionFiles = Object.keys(files).length > 0;
  const hasFiles = Boolean(bannerFile) || hasSectionFiles;
  const sectionsChanged = hasSectionFiles || JSON.stringify(sections) !== JSON.stringify(storedSections);
  const appearancePatch = appearanceChanges(appearance, saved.landingPage);
  const hasChanges = Boolean(bannerFile) || sectionsChanged || Object.keys(appearancePatch).length > 0;
  const previewPage = {
    ...saved.landingPage, ...appearance, banner: appearance.banner.trim(), sections, highlights: highlightLines(appearance.highlights),
  };
  const readOnly = saved.status === 'cancelled';

  function changed() {
    setProblem(null);
    setMessage('');
  }

  function changeSection(id, patch) {
    setSections((current) => current.map((section) => section.id === id ? { ...section, ...patch } : section));
    changed();
  }

  function chooseFile(id, file) {
    setFiles((current) => {
      const next = { ...current };
      if (file) next[id] = file;
      else delete next[id];
      return next;
    });
    changed();
  }

  function addSection() {
    const section = newSection(type, saved.name);
    setSections((current) => [...current, section]);
    setSelected(section.id);
    changed();
  }

  function moveSection(from, direction) {
    setSections((current) => {
      const next = [...current];
      [next[from], next[from + direction]] = [next[from + direction], next[from]];
      return next;
    });
    changed();
  }

  function removeSection(position) {
    const removed = sections[position];
    const next = sections.filter((section) => section.id !== removed.id);
    setSections(next);
    if (selected === removed.id) setSelected(next[Math.min(position, next.length - 1)]?.id);
    chooseFile(removed.id, null);
  }

  function showProblem(text, fields = {}, conflict = false) {
    const match = Object.keys(fields).map((field) => /^sections\.(\d+)\./.exec(field)).find(Boolean);
    if (match && sections[Number(match[1])]) setSelected(sections[Number(match[1])].id);
    setProblem({ text, fields, conflict });
  }

  async function save(submission) {
    submission.preventDefault();
    if (operation.current || !hasChanges || readOnly) return;

    const errors = {
      ...appearanceErrors(appearance, appearancePatch),
      ...(sectionsChanged && sectionErrors(sections, files)),
    };
    const bannerError = bannerFile ? imageFileError(bannerFile)
      : appearancePatch.banner && !isHttpsImageUrl(appearancePatch.banner) ? 'Enter an HTTPS image URL without credentials.' : '';
    if (bannerError) errors.banner = bannerError;
    if (Object.keys(errors).length) {
      showProblem('Check the highlighted fields and try again.', errors);
      return;
    }

    const controller = new AbortController();
    operation.current = controller;
    setPending(true);
    changed();
    const outgoing = [...sections];
    const data = { revision: saved.revision ?? 0, ...appearancePatch, ...(sectionsChanged && { sections: outgoing }) };
    let uploadingField;

    try {
      for (const [position, section] of outgoing.entries()) {
        if (!files[section.id]) continue;
        uploadingField = `sections.${position}.image`;
        const image = await uploadImage(request, files[section.id], 'landing-page', controller.signal);
        if (controller.signal.aborted) return;
        outgoing[position] = { ...section, image };
        changeSection(section.id, { image });
        chooseFile(section.id, null);
      }
      if (bannerFile) {
        uploadingField = 'banner';
        const banner = await uploadImage(request, bannerFile, 'landing-page', controller.signal);
        if (controller.signal.aborted) return;
        data.banner = banner;
        setAppearance((current) => ({ ...current, banner }));
        setBannerFile(null);
      }
      uploadingField = undefined;

      const { event: updated } = await request(path + '/landing-page', {
        method: 'PATCH',
        data,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setSaved(updated);
      setSections(eventSections(updated));
      setAppearance(pageAppearance(updated.landingPage));
      setMessage('Landing page saved.');
    } catch (error) {
      if (controller.signal.aborted) return;
      const response = error.response;
      const text = response?.data?.message || 'Couldn’t save changes. Check your connection and try again.';
      if (uploadingField) {
        const label = uploadingField === 'banner' ? 'landing page banner' : 'section image';
        showProblem(`Check the ${label} and try again.`, { [uploadingField]: text });
      } else {
        showProblem(text, response?.data?.errors || {}, response?.status === 409);
      }
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return (
    <div className={`landing-builder${readOnly ? ' landing-builder-read-only' : ''}`}>
      {!readOnly && (
        <form className="landing-controls" onSubmit={save} aria-busy={pending} noValidate>
          {problem && (
            <div className="form-notice" role="alert">
              <CircleAlert size={18} aria-hidden="true" />
              <div>
                {problem.fields.sections || problem.text}
                {problem.conflict && <button type="button" className="btn btn-link p-0 ms-2" onClick={onReload}>Reload event</button>}
              </div>
            </div>
          )}
          {message && <p className="event-success" role="status">{message}</p>}
          <fieldset className="landing-controls" disabled={pending}>
            <LandingAppearance value={appearance} errors={problem?.fields || {}} bannerFile={bannerFile}
              onBannerFileChange={(file) => { setBannerFile(file); changed(); }}
              onChange={(patch) => { setAppearance((current) => ({ ...current, ...patch })); changed(); }} />
            <section className="card workspace-panel landing-outline">
              <h2>Page sections</h2>
              <SectionOrder sections={sections} selected={selected} onSelect={setSelected} onMove={moveSection} onRemove={removeSection} />
              <div className="section-add">
                <div>
                  <label className="form-label" htmlFor="new-landing-section">Section type</label>
                  <select id="new-landing-section" className="form-select" value={type} onChange={(entry) => setType(entry.target.value)}>
                    {Object.entries(sectionKinds).map(([key, kind]) => <option key={key} value={key}>{kind.label}</option>)}
                  </select>
                </div>
                <button type="button" className="btn eventflow-secondary" onClick={addSection} disabled={sections.length >= sectionLimit}>
                  <Plus size={17} aria-hidden="true" /> Add section
                </button>
              </div>
            </section>
            {index !== -1 && (
              <SectionEditor key={selected} section={sections[index]} index={index} file={files[selected]}
                onChange={(patch) => changeSection(selected, patch)} onFileChange={(file) => chooseFile(selected, file)}
                errors={problem?.fields || {}} />
            )}
            <button type="submit" className="btn eventflow-button landing-save" disabled={!hasChanges}>
              {pending ? <LoaderCircle size={17} className="session-spinner" aria-hidden="true" /> : <Save size={17} aria-hidden="true" />}
              {pending ? (hasFiles ? 'Uploading images…' : 'Saving…') : 'Save landing page'}
            </button>
          </fieldset>
        </form>
      )}

      <LandingPreview event={saved} page={previewPage} imageFiles={files} bannerFile={bannerFile} />
    </div>
  );
}

export default function LandingPageEditor() {
  const { eventId } = useParams();
  const path = `/events/${encodeURIComponent(eventId)}`;
  const { data, loading, error, reload } = useWorkspaceData(path);
  const event = data?.event;

  return (
    <div className="workspace-content dashboard-content">
      <Link className="auth-back" to="/dashboard/events"><ArrowLeft size={16} aria-hidden="true" /> Back to events</Link>
      <header className="workspace-heading workspace-heading-action">
        <div><h1>Landing page</h1>{event && <p>{event.name}</p>}</div>
        {event && <EventStatus status={event.status} />}
      </header>
      {event && <EventNavigation eventId={event.id} />}
      {loading && <WorkspaceLoading layout="form">Loading landing page…</WorkspaceLoading>}
      {error && ([400, 404].includes(error.response?.status)
        ? <WorkspaceError message="This event is unavailable." />
        : <WorkspaceError message="Couldn’t load the landing page." onRetry={reload} />)}
      {event && <LandingBuilder key={event.id} event={event} path={path} onReload={reload} />}
    </div>
  );
}
