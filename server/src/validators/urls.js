const { z } = require('zod');

function optionalUrl(protocols) {
  return z.string().trim().max(1000).refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return protocols.includes(url.protocol) && value.toLowerCase().startsWith(url.protocol + '//')
        && !url.username && !url.password;
    } catch {
      return false;
    }
  }, protocols.length === 1 ? 'Enter an HTTPS URL without credentials.' : 'Enter an HTTP or HTTPS URL without credentials.').optional();
}

module.exports = { optionalUrl };
