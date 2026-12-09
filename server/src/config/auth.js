class AuthConfigurationError extends Error {}

const secondsPerUnit = { s: 1, m: 60, h: 3600, d: 86400 };

function readAuthConfig(env = process.env) {
  const secret = env.JWT_SECRET?.trim();
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new AuthConfigurationError('Set JWT_SECRET in server/.env to a randomly generated secret of at least 32 bytes.');
  }

  const lifetime = /^(\d+)([smhd])?$/.exec(env.JWT_EXPIRES_IN?.trim() || '1h');
  const expiresIn = lifetime ? Number(lifetime[1]) * secondsPerUnit[lifetime[2] || 's'] : 0;
  if (!Number.isSafeInteger(expiresIn) || expiresIn < 1) {
    throw new AuthConfigurationError('Set JWT_EXPIRES_IN to a positive duration such as 1h or 3600 seconds.');
  }

  return { secret, expiresIn };
}

module.exports = { readAuthConfig, AuthConfigurationError };
