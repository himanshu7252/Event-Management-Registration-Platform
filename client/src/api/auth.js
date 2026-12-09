import { api, authorizedRequest } from './client.js';

export async function submitCredentials(mode, credentials, signal) {
  const endpoint = mode === 'register' ? '/auth/register' : '/auth/login';
  const { data } = await api.post(endpoint, credentials, { signal });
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
