export const imageUploadLimitMb = import.meta.env?.VITE_IMAGE_UPLOAD_LIMIT_MB === '4' ? 4 : 5;
const maxSize = imageUploadLimitMb * 1024 * 1024;
const mimeTypes = ['image/jpeg', 'image/png', 'image/webp'];

export const imageAccept = mimeTypes.join(',');

export function imageFileError(file) {
  if (!file) return '';
  if (file.size > maxSize) return `Images must be ${imageUploadLimitMb} MB or smaller.`;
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
