import { CircleAlert } from 'lucide-react';
import { Navigate, Outlet } from 'react-router-dom';
import { WorkspaceLoading } from '../components/common/WorkspaceStates.jsx';
import { useAuth } from '../context/auth-context.js';

export default function ProtectedRoute({ guestOnly = false }) {
  const { status, retry, signOut } = useAuth();

  if (status === 'checking') {
    return (
      <main className="session-state">
        <WorkspaceLoading>Checking your session…</WorkspaceLoading>
      </main>
    );
  }

  if (status === 'unavailable') {
    return (
      <main className="session-state">
        <div className="card workspace-panel session-panel">
          <CircleAlert size={26} aria-hidden="true" />
          <div role="alert">
            <h1 className="h4">Couldn’t verify your session</h1>
            <p>Check your connection and try again.</p>
          </div>
          <div className="d-flex flex-wrap gap-2">
            <button className="btn eventflow-button" type="button" onClick={retry}>Try again</button>
            <button className="btn eventflow-secondary" type="button" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </main>
    );
  }

  if (status === 'guest' && !guestOnly) return <Navigate to="/login" replace />;
  if (status === 'authenticated' && guestOnly) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
