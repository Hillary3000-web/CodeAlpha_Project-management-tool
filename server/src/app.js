import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';
import { prisma } from './db.js';
import { requireAuth } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { authRouter } from './routes/auth.js';
import { projectsRouter } from './routes/projects.js';
import { commentsRouter, tasksRouter } from './routes/tasks.js';

/** Real-time notifications do nothing until the socket server is attached (and in most tests). */
export const silentRealtime = {
  boardChanged() {},
  projectDeleted() {},
  async revoke() {},
};

export function createApp({ realtime = silentRealtime } = {}) {
  const app = express();
  app.locals.realtime = realtime;

  app.set('trust proxy', 1); // behind the host's proxy, so rate limits see real client IPs
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.clientOrigins }));
  app.use(express.json({ limit: '100kb' }));

  // Slows down password guessing: 20 attempts per 15 minutes per IP.
  const limiter = config.rateLimit
    ? rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 20,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
      })
    : (req, res, next) => next();

  app.get('/api/health', async (req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'database unavailable' });
    }
  });

  app.use('/api/auth', authRouter({ limiter }));
  app.use('/api/projects', requireAuth, projectsRouter());
  app.use('/api/tasks', requireAuth, tasksRouter());
  app.use('/api/comments', requireAuth, commentsRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
