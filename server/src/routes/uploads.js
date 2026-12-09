const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const { authenticate } = require('../middleware/authenticate');
const { readImageFile } = require('../middleware/image-upload');

const uploadFields = z.strictObject({
  purpose: z.enum(['event-banner', 'event-logo', 'landing-page']).default('landing-page'),
});

function uploadRoutes(tokens, images) {
  const router = Router();
  const limit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Too many image uploads. Please wait and try again.' },
  });

  router.post('/image', authenticate(tokens), limit, readImageFile('image', 'image'), async (request, response) => {
    const fields = uploadFields.safeParse(request.body || {});
    if (!fields.success) return response.status(400).json({ message: 'Choose a supported image purpose.' });
    const image = await images.upload(request.file, { purpose: fields.data.purpose, organizationId: request.user.id });
    return response.status(201).json({ url: image.url });
  });
  return router;
}

module.exports = { uploadRoutes };
