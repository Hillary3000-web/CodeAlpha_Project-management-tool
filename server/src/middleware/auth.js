import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { unauthorized } from '../errors.js';

export const signToken = (user) =>
  jwt.sign({ sub: user.id, email: user.email }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });

/** Returns the user id inside a valid token, or null. */
export function verifyToken(token) {
  if (typeof token !== 'string' || !token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

/** Requires `Authorization: Bearer <token>` and sets req.userId. */
export function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  const userId = scheme === 'Bearer' ? verifyToken(token) : null;
  // 401 (not 403) tells the app to sign the user in again.
  if (!userId) return next(unauthorized('Your session has expired. Please sign in again.'));
  req.userId = userId;
  next();
}
