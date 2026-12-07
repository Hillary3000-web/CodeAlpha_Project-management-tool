import { badRequest } from '../errors.js';

/**
 * Parses req.body with a zod schema. On success the cleaned value replaces req.body;
 * otherwise the first problem becomes a 400 with a readable message.
 */
export const validateBody = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body ?? {});
  if (!result.success) {
    const issue = result.error.issues[0];
    return next(badRequest(issue?.message || 'Invalid request'));
  }
  req.body = result.data;
  next();
};
