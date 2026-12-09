const maxSize = 5 * 1024 * 1024;
const mimeTypes = ['image/jpeg', 'image/png', 'image/webp'];

export const imageAccept = mimeTypes.join(',');

export function imageFileError(file) {
  if (!file) return '';
  if (file.size > maxSize) return 'Images must be 5 MB or smaller.';
  if (!file.size || !mimeTypes.includes(file.type)) return 'Choose a JPG, PNG, or WebP image.';
  return '';
}

export function isHttpsImageUrl(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && value.toLowerCase().startsWith('https://') && !url.username && !url.password;
  } catch {
    return false;
  }
}
