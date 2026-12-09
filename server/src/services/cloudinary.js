const { v2: cloudinary } = require('cloudinary');

function createCloudinaryProvider(env = process.env) {
  const cloudName = env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) return null;
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });

  return {
    upload(buffer, publicId) {
      return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream({
          resource_type: 'image',
          allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
          public_id: publicId,
          overwrite: false,
          timeout: 10000,
        }, (error, result) => error ? reject(error) : resolve(result));
        stream.once('error', reject);
        stream.end(buffer);
      });
    },

    remove(publicId) {
      return cloudinary.uploader.destroy(publicId, { resource_type: 'image', timeout: 10000 });
    },
  };
}

module.exports = { createCloudinaryProvider };
