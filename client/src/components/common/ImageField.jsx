import { useEffect, useId, useRef, useState } from 'react';
import { imageAccept, imageFileError, imageUploadLimitMb, isHttpsImageUrl } from '../../utils/images.js';

export default function ImageField({ name, label, urlLabel, url, file, onUrlChange, onFileChange, error }) {
  const id = useId();
  const picker = useRef(null);
  const preview = useRef(null);
  const [unavailableSource, setUnavailableSource] = useState(null);
  const fileError = imageFileError(file);
  const source = file || url;
  const canPreview = !fileError && (file || isHttpsImageUrl(url));
  const message = fileError || error;

  useEffect(() => {
    if (!file) {
      if (picker.current?.value) picker.current.value = '';
      return;
    }
    if (fileError || !preview.current) return;
    const objectUrl = URL.createObjectURL(file);
    preview.current.src = objectUrl;
    return () => URL.revokeObjectURL(objectUrl);
  }, [file, fileError]);

  function clearFile() {
    if (picker.current) picker.current.value = '';
    onFileChange(null);
  }

  return (
    <div className="image-field">
      <label className="form-label" htmlFor={`${id}-image`}>{label}<span className="field-optional">Optional</span></label>
      <input
        className="form-control"
        ref={picker}
        id={`${id}-image`}
        name={`${name}Image`}
        type="file"
        accept={imageAccept}
        aria-invalid={Boolean(message)}
        aria-describedby={`${id}-hint${message ? ` ${id}-error` : ''}`}
        onChange={(event) => { setUnavailableSource(null); onFileChange(event.target.files?.[0] || null); }}
      />
      <small className="field-hint" id={`${id}-hint`}>JPG, PNG or WebP · Up to {imageUploadLimitMb} MB</small>
      {message && <small className="field-error" id={`${id}-error`}>{message}</small>}
      {canPreview && (
        <div className="image-field-preview">
          {unavailableSource === source
            ? <small className="field-hint">Preview unavailable</small>
            : <img ref={preview} src={file ? undefined : url} alt={`${label} preview`}
              referrerPolicy="no-referrer" onError={() => setUnavailableSource(source)} />}
        </div>
      )}
      <div className="image-field-url">
        <label className="form-label" htmlFor={`${id}-url`}>{urlLabel}</label>
        <input
          className="form-control"
          id={`${id}-url`}
          name={name}
          type="url"
          maxLength={1000}
          value={url}
          placeholder="https://…"
          aria-invalid={Boolean(error && !file)}
          aria-describedby={error && !file ? `${id}-error` : undefined}
          onChange={(event) => { if (file) clearFile(); setUnavailableSource(null); onUrlChange(event.target.value); }}
        />
      </div>
      {source && <button type="button" className="btn eventflow-secondary image-field-remove"
        onClick={() => { clearFile(); onUrlChange(''); }}>
        Remove {label.toLowerCase()}
      </button>}
    </div>
  );
}
