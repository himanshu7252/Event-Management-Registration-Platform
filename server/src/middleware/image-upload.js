const multer = require('multer');
const { ImageUploadError, maxImageSize } = require('../services/image-service');

const multipart = multer({
  storage: multer.memoryStorage(),
  limits: {
    // Busboy truncates at its limit. The image service enforces the inclusive 5 MB boundary.
    fileSize: maxImageSize + 1,
    files: 1,
    fields: 6,
    parts: 8,
    fieldSize: 4096,
  },
});

function readImageFile(partName, field) {
  const parse = multipart.single(partName);
  return (request, response, next) => {
    if (!request.is('multipart/form-data')) return next();
    return parse(request, response, (error) => {
      if (!error) return next();
      if (error.code === 'LIMIT_FILE_SIZE') {
        return next(new ImageUploadError(413, 'Images must be 5 MB or smaller.', field));
      }
      return next(new ImageUploadError(400, 'Send one image and valid form fields.', field));
    });
  };
}

module.exports = { readImageFile };
