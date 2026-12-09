import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: 5000,
  allowAbsoluteUrls: false,
});

export async function authorizedRequest(token, path, options) {
  const { data } = await api.request({
    ...options,
    url: path,
    headers: { Authorization: `Bearer ${token}` },
  });
  return data;
}
