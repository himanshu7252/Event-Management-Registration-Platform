const Organization = require('../models/organization');

function unauthorized(response) {
  return response.set('WWW-Authenticate', 'Bearer').status(401).json({ message: 'Sign in to continue.' });
}

function authenticate(tokenService) {
  return async (request, response, next) => {
    const authorization = request.get('Authorization') || '';
    const bearer = /^Bearer +([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(authorization);
    if (!bearer) return unauthorized(response);

    let organizationId;
    try {
      organizationId = tokenService.readSubject(bearer[1]);
    } catch {
      return unauthorized(response);
    }
    if (!organizationId) return unauthorized(response);

    const organization = await Organization.findOne({ _id: organizationId, isActive: true });
    if (!organization) return unauthorized(response);

    request.user = organization;
    return next();
  };
}

module.exports = { authenticate };
