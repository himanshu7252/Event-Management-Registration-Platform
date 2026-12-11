import { useEffect, useState } from 'react';
import { useAuth } from '../context/auth-context.js';

function isTemporaryFailure(error) {
  if (error.response) return [408, 502, 503, 504].includes(error.response.status);
  return ['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT'].includes(error.code);
}

export function useWorkspaceData(path) {
  const { request } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const key = `${path}:${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let retryTimer;

    async function load(canRetry) {
      try {
        const data = await request(path, { method: 'GET', signal, timeout: 15000 });
        if (!signal.aborted) setResult({ key, data });
      } catch (error) {
        if (signal.aborted) return;
        if (canRetry && isTemporaryFailure(error)) {
          retryTimer = setTimeout(() => load(false), 350);
          return;
        }
        setResult({ key, error });
      }
    }

    void load(true);
    return () => {
      clearTimeout(retryTimer);
      controller.abort();
    };
  }, [key, path, request]);

  return {
    loading: result?.key !== key,
    data: result?.key === key ? result.data : undefined,
    error: result?.key === key ? result.error : undefined,
    reload: () => setAttempt((current) => current + 1),
  };
}
