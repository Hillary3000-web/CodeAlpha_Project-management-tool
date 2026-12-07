import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../db.js';
import { badRequest, conflict, unauthorized } from '../errors.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../schemas.js';
import { createDemoWorkspace, deleteExpiredDemos } from '../demo.js';

export const publicUser = (user) => ({ id: user.id, name: user.name, email: user.email, isDemo: user.isDemo });

const session = (user) => ({ token: signToken(user), user: publicUser(user) });

// A real hash to compare against when the email is unknown, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10);

export function authRouter({ limiter }) {
  const router = Router();

  router.post('/register', limiter, validateBody(registerSchema), async (req, res) => {
    const { name, email, password } = req.body;
    if (await prisma.user.findUnique({ where: { email } })) {
      throw conflict('An account with this email already exists. Try signing in.');
    }
    const user = await prisma.user.create({
      data: { name, email, passwordHash: await bcrypt.hash(password, 10) },
    });
    res.status(201).json(session(user));
  });

  router.post('/login', limiter, validateBody(loginSchema), async (req, res) => {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });
    const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !valid) throw unauthorized('Incorrect email or password.');
    res.json(session(user));
  });

  // "Try the demo": a fresh account with a sample board and a teammate, no sign-up needed.
  router.post('/demo', limiter, async (req, res) => {
    // Housekeeping: each new demo clears out ones older than a day, so they can't pile up.
    await deleteExpiredDemos().catch(() => {});
    const user = await createDemoWorkspace();
    if (!user) throw badRequest('Could not create a demo account. Please try again.');
    res.status(201).json(session(user));
  });

  router.get('/me', requireAuth, async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) throw unauthorized('Account not found.');
    res.json(publicUser(user));
  });

  return router;
}
