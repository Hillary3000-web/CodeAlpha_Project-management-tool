import crypto from 'node:crypto';

const env = process.env;
const isProduction = env.NODE_ENV === 'production';

/** Reads settings from the environment once, failing fast on anything unsafe for production. */
function loadConfig() {
  let jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) {
    if (isProduction) {
      throw new Error('JWT_SECRET must be set to at least 32 characters in production.');
    }
    jwtSecret = crypto.randomBytes(32).toString('hex');
    if (env.NODE_ENV !== 'test') {
      console.warn('JWT_SECRET is not set: using a random one, so logins reset when the server restarts.');
    }
  }

  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set. See server/.env.example.');
  }

  return {
    isProduction,
    port: Number(env.PORT) || 3000,
    jwtSecret,
    jwtExpiresIn: env.JWT_EXPIRES_IN || '7d',
    // Sites allowed to call the API, comma-separated.
    clientOrigins: (env.CLIENT_ORIGIN || 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim().replace(/\/+$/, ''))
      .filter(Boolean),
    // Turned off in tests so a suite can sign in many times.
    rateLimit: env.NODE_ENV !== 'test',
  };
}

export const config = loadConfig();
