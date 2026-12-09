import { useCallback, useEffect, useState } from 'react';
import { getCurrentOrganization, submitCredentials } from '../api/auth.js';
import { authorizedRequest } from '../api/client.js';
import { AuthContext } from './auth-context.js';

const tokenKey = 'eventflow.accessToken';
const guest = { status: 'guest' };

function readToken() {
  try { return sessionStorage.getItem(tokenKey); }
  catch { return null; }
}

function saveToken(token) {
  try {
    if (token) sessionStorage.setItem(tokenKey, token);
    else sessionStorage.removeItem(tokenKey);
  } catch {
    // The current session still works in memory when storage is unavailable.
  }
}

export default function AuthProvider({ children }) {
  const [session, setSession] = useState(() => {
    const token = readToken();
    return token ? { status: 'checking', token } : guest;
  });

  useEffect(() => {
    if (session.status !== 'checking') return;
    const controller = new AbortController();
    const { token } = session;

    getCurrentOrganization(token, controller.signal)
      .then((organization) => {
        if (controller.signal.aborted) return;
        setSession((current) => current === session ? { status: 'authenticated', token, organization } : current);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error.response?.status === 401) {
          if (readToken() === token) saveToken(null);
          setSession((current) => current === session ? guest : current);
        } else {
          setSession((current) => current === session ? { status: 'unavailable', token } : current);
        }
      });

    return () => controller.abort();
  }, [session]);

  async function authenticate(mode, credentials, signal, logoFile) {
    const { token, organization } = await submitCredentials(mode, credentials, signal, logoFile);
    if (signal.aborted) return;

    saveToken(token);
    setSession({ status: 'authenticated', token, organization });
  }

  const request = useCallback(async (path, options = {}) => {
    const { token, status } = session;
    if (status !== 'authenticated') throw new Error('Sign in to continue.');

    try {
      return await authorizedRequest(token, path, options);
    } catch (error) {
      if (error.response?.status === 401 && !options.signal?.aborted) {
        if (readToken() === token) saveToken(null);
        setSession((current) => current === session ? guest : current);
      }
      throw error;
    }
  }, [session]);

  function signOut() {
    saveToken(null);
    setSession(guest);
  }

  function retry() {
    setSession((current) => current.status === 'unavailable'
      ? { status: 'checking', token: current.token }
      : current);
  }

  return (
    <AuthContext.Provider value={{ status: session.status, organization: session.organization, request, authenticate, signOut, retry }}>
      {children}
    </AuthContext.Provider>
  );
}
