import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { WorkspaceLoading } from '../components/common/WorkspaceStates.jsx';
import { api } from '../api/client.js';

export default function ApiStatus() {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const status = result?.attempt === attempt ? result.status : 'loading';

  useEffect(() => {
    const controller = new AbortController();

    api.get('/health', { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          setResult({ attempt, status: data?.status === 'ok' ? 'ok' : 'error' });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ attempt, status: 'error' });
      });

    return () => controller.abort();
  }, [attempt]);

  const messages = {
    ok: ['API connected', 'Express can connect to MongoDB.'],
    error: ['API unavailable', 'Check that Express is running and connected to MongoDB, then try again.'],
  };

  return (
    <main className="container eventflow-shell">
      <Link className="auth-back" to="/">Back to EventFlow</Link>
      <h1 className="eventflow-title">System status</h1>
      {status === 'loading' ? <WorkspaceLoading>Checking API…</WorkspaceLoading> : (
        <section className="card eventflow-card" aria-labelledby="api-status-title">
          <div className="card-body">
            <div role={status === 'error' ? 'alert' : 'status'}>
              <div className="d-flex align-items-center gap-2">
                <span className={`status-dot status-dot-${status}`} aria-hidden="true" />
                <h2 id="api-status-title" className="h5 mb-0">{messages[status][0]}</h2>
              </div>
              <p className="status-description mt-2 mb-3">{messages[status][1]}</p>
            </div>
            <button
              type="button"
              className="btn eventflow-button"
              onClick={() => setAttempt((current) => current + 1)}
            >
              Check again
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
