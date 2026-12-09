const { randomUUID } = require('node:crypto');

const maxImageSize = 5 * 1024 * 1024;
const supportedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

class ImageUploadError extends Error {
  constructor(status, message, field = 'image') {
    super(message);
    this.status = status;
    this.field = field;
  }
}

async function validateImage(file, field) {
  if (!file?.buffer?.length) throw new ImageUploadError(400, 'Choose an image to upload.', field);
  if (file.buffer.length > maxImageSize) throw new ImageUploadError(413, 'Images must be 5 MB or smaller.', field);

  if (supportedMimeTypes.has(file.mimetype)) {
    const { fileTypeFromBuffer } = await import('file-type');
    const detected = await fileTypeFromBuffer(file.buffer).catch(() => null);
    if (detected?.mime === file.mimetype) return;
  }

  throw new ImageUploadError(415, 'Upload a valid JPG, PNG, or WebP image.', field);
}

function createImageService(provider) {
  return {
    async upload(file, { purpose, organizationId, field } = {}) {
      await validateImage(file, field);
      if (!provider) throw new ImageUploadError(503, 'Image uploads are not configured on this server.', field);

      const publicId = `eventflow/${organizationId || 'signup'}/${purpose}/${randomUUID()}`;
      try {
        const result = await provider.upload(file.buffer, publicId);
        const url = new URL(result.secure_url);
        if (url.protocol !== 'https:' || url.username || url.password || !result.public_id) {
          throw new Error('Invalid image provider response.');
        }
        return { url: url.href, publicId: result.public_id };
      } catch {
        throw new ImageUploadError(502, 'Image storage could not save the upload. Please try again.', field);
      }
    },

    async discard(asset) {
      if (!asset) return;
      try {
        await provider.remove(asset.publicId);
      } catch {
        console.error('Could not remove an unused signup image.');
      }
    },
  };
}

module.exports = { createImageService, ImageUploadError, maxImageSize };
