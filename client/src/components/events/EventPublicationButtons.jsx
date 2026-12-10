import { Globe, LoaderCircle, Lock } from 'lucide-react';

export default function EventPublicationButtons({ event, pending, onAction }) {
  if (event.status === 'cancelled') return null;

  const published = event.status === 'published';
  const action = published ? 'unpublish' : 'publish';
  return (
    <>
      <button type="button" className={'btn ' + (published ? 'eventflow-secondary' : 'eventflow-button')}
        disabled={Boolean(pending)} onClick={() => onAction(action)}>
        {pending === action ? <LoaderCircle size={17} className="session-spinner" aria-hidden="true" />
          : <Globe size={17} aria-hidden="true" />}
        {published ? 'Unpublish event' : 'Publish event'}
      </button>
      {published && event.registrationsOpen && (
        <button type="button" className="btn eventflow-secondary" disabled={Boolean(pending)}
          onClick={() => onAction('close-registrations')}>
          {pending === 'close-registrations' ? <LoaderCircle size={17} className="session-spinner" aria-hidden="true" />
            : <Lock size={17} aria-hidden="true" />}
          Close registrations
        </button>
      )}
    </>
  );
}
