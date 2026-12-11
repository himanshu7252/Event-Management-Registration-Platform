import { CircleAlert } from 'lucide-react';

export function WorkspaceLoading({ children, layout = 'panel' }) {
  const hasRows = layout === 'list' || layout === 'dashboard';

  return (
    <div className="workspace-skeleton" role="status">
      <span className="visually-hidden">{children}</span>
      <div className="skeleton-content" aria-hidden="true">
        {layout === 'dashboard' && (
          <div className="skeleton-metrics">
            {['events', 'active', 'registrations'].map((metric) => (
              <div key={metric} className="card workspace-panel skeleton-card">
                <span className="skeleton-piece skeleton-short" />
                <span className="skeleton-piece skeleton-number" />
              </div>
            ))}
          </div>
        )}
        <div className="card workspace-panel skeleton-card">
          {layout === 'event' && <span className="skeleton-piece skeleton-banner" />}
          <span className="skeleton-piece skeleton-title" />
          {layout === 'form' && (
            <div className="skeleton-fields">
              <span className="skeleton-piece skeleton-field" />
              <span className="skeleton-piece skeleton-field" />
              <span className="skeleton-piece skeleton-field" />
              <span className="skeleton-piece skeleton-field" />
            </div>
          )}
          {hasRows ? (
            <>
              <span className="skeleton-piece skeleton-row" />
              <span className="skeleton-piece skeleton-row" />
              <span className="skeleton-piece skeleton-row" />
            </>
          ) : (
            <>
              <span className="skeleton-piece" />
              <span className="skeleton-piece skeleton-short" />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function WorkspaceError({ message, onRetry }) {
  return (
    <div className="card workspace-panel workspace-empty">
      <div role="alert">
        <CircleAlert size={23} aria-hidden="true" />
        <p>{message}</p>
      </div>
      {onRetry && <button type="button" className="btn eventflow-secondary" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function WorkspaceEmpty({ icon: Icon, title, children, action }) {
  return (
    <div className="card workspace-panel workspace-empty">
      <Icon size={26} aria-hidden="true" />
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}
