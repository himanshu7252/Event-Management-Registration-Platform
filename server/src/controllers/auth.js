const bcrypt = require('bcryptjs');
const Organization = require('../models/organization');

const passwordCost = 12;
const dummyHash = bcrypt.hashSync('EventFlow dummy credential', passwordCost);

function profile(organization) {
  const { id, name, email, phone, logo, description } = organization;
  return { id, name, email, phone, logo: logo || '', description: description || '' };
}

function createAuthController(tokenService, images) {
  function authenticated(organization) {
    return { token: tokenService.issue(organization.id), organization: profile(organization) };
  }

  return {
    async register(request, response) {
      const { name, email, phone, password, logo, description } = request.body;
      if (request.file && await Organization.exists({ email })) {
        return response.status(409).json({ message: 'An organization already uses that email.' });
      }
      const passwordHash = await bcrypt.hash(password, passwordCost);
      const image = request.file ? await images.upload(request.file, { purpose: 'organization-logo', field: 'logo' }) : null;
      let organization;
      try {
        organization = await Organization.create({ name, email, phone, passwordHash, logo: image?.url || logo, description });
      } catch (error) {
        if (error.code === 11000) {
          await images.discard(image);
          return response.status(409).json({ message: 'An organization already uses that email.' });
        }
        throw error;
      }

      return response.status(201).json(authenticated(organization));
    },

    async login(request, response) {
      const { email, password } = request.body;
      const organization = await Organization.findOne({ email }).select('+passwordHash');
      const matches = await bcrypt.compare(password, organization?.passwordHash || dummyHash);
      if (!organization?.isActive || !matches) {
        return response.status(401).json({ message: 'Invalid email or password.' });
      }

      return response.json(authenticated(organization));
    },

    me(request, response) {
      return response.json({ organization: profile(request.user) });
    },
  };
}

module.exports = { createAuthController };
