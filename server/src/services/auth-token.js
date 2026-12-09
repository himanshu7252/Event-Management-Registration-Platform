const jwt = require('jsonwebtoken');

const algorithm = 'HS256';
const claims = { issuer: 'eventflow', audience: 'eventflow-api' };

function createTokenService({ secret, expiresIn }) {
  return {
    issue(organizationId) {
      return jwt.sign({}, secret, { ...claims, algorithm, expiresIn, subject: organizationId });
    },

    readSubject(token) {
      const payload = jwt.verify(token, secret, { ...claims, algorithms: [algorithm] });
      if (typeof payload !== 'object' || !Number.isSafeInteger(payload.exp)
          || typeof payload.sub !== 'string' || !/^[a-f\d]{24}$/i.test(payload.sub)) {
        return null;
      }
      return payload.sub;
    },
  };
}

module.exports = { createTokenService };
