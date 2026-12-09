import { api, authorizedRequest } from './client.js';
import { uploadTimeout } from './uploads.js';

export async function submitCredentials(mode, credentials, signal, logoFile) {
  const endpoint = mode === 'register' ? '/auth/register' : '/auth/login';
  let body = credentials;
  if (mode === 'register' && logoFile) {
    body = new FormData();
    for (const [key, value] of Object.entries(credentials)) body.append(key, value);
    body.append('logoImage', logoFile);
  }
  const { data } = await api.post(endpoint, body, { signal, ...(logoFile && { timeout: uploadTimeout }) });
  if (typeof data?.token !== 'string' || !data.organization?.id) {
    throw new Error('Authentication response was incomplete.');
  }
  return data;
}

export async function getCurrentOrganization(token, signal) {
  const data = await authorizedRequest(token, '/auth/me', { signal });
  if (!data?.organization?.id) throw new Error('Organization response was incomplete.');
  return data.organization;
}
