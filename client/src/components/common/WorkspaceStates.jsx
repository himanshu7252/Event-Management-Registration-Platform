import { CircleAlert, LoaderCircle } from 'lucide-react';

export function WorkspaceLoading({ children }) {
  return (
    <div className="card workspace-panel workspace-state" role="status">
      <LoaderCircle className="session-spinner" size={22} aria-hidden="true" />
      <span>{children}</span>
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
