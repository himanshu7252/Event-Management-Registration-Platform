export const uploadTimeout = 20000;

export async function uploadImage(request, file, purpose, signal) {
  const body = new FormData();
  body.append('image', file);
  body.append('purpose', purpose);
  const { url } = await request('/uploads/image', { method: 'POST', data: body, timeout: uploadTimeout, signal });
  return url;
}
