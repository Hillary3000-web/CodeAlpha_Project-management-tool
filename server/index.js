require('dotenv').config();
const crypto = require('crypto');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const isProduction = process.env.NODE_ENV === 'production';

// --- CONFIG ---

// The secret that signs login tokens. Production refuses to start without a strong one;
// development falls back to a random secret (so logins reset when the server restarts).
let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  if (isProduction) {
    console.error('JWT_SECRET must be set to at least 32 characters in production.');
    process.exit(1);
  }
  JWT_SECRET = crypto.randomBytes(32).toString('hex');
  console.warn('JWT_SECRET is not set: using a random one. Logins will reset when the server restarts.');
}
const TOKEN_TTL = process.env.JWT_EXPIRES_IN || '7d';

// Only these sites may call the API (comma-separated).
const ALLOWED_ORIGINS = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: ALLOWED_ORIGINS, methods: ['GET', 'POST', 'PUT', 'DELETE'] },
});

const prisma = new PrismaClient();
app.set('trust proxy', 1); // behind the hosting provider's proxy, so rate limits see real IPs
app.use(cors({ origin: ALLOWED_ORIGINS }));
app.use(express.json({ limit: '100kb' }));

// --- HELPERS ---

const signToken = (user) => jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: TOKEN_TTL });

const publicUser = (user) => ({ id: user.id, name: user.name, email: user.email });

// Returns a trimmed string, or null when the value is missing, not text, empty or too long.
const text = (value, max) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= max ? trimmed : null;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The project, if this user may see and change it; otherwise null.
const accessibleProject = (projectId, userId) =>
  typeof projectId === 'string' ? prisma.project.findFirst({ where: { id: projectId, ownerId: userId } }) : null;

// --- MIDDLEWARE ---

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: 'Access denied' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    // 401 (not 403) so the app knows to sign the user in again.
    if (err) return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    req.user = user;
    next();
  });
};

// Slows down password guessing: 20 attempts per 15 minutes per IP.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in a few minutes.' },
});

// --- HEALTH ---

app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'database unavailable' });
  }
});

// --- AUTH ROUTES ---

app.post('/api/auth/register', authLimiter, async (req, res) => {
  try {
    const name = text(req.body?.name, 80);
    const email = text(req.body?.email, 254)?.toLowerCase();
    const { password } = req.body ?? {};

    if (!name) return res.status(400).json({ error: 'Please enter your name.' });
    if (!email || !EMAIL.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
    if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
      return res.status(400).json({ error: 'Password must be 8 to 72 characters.' });
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) return res.status(400).json({ error: 'Email already exists' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { email, password: hashedPassword, name },
    });

    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const email = text(req.body?.email, 254)?.toLowerCase();
    const { password } = req.body ?? {};
    if (!email || typeof password !== 'string') return res.status(400).json({ error: 'Invalid credentials' });

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }

    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

app.get('/api/auth/me', authenticateToken, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(401).json({ error: 'Account not found' });
    res.json(publicUser(user));
  } catch (err) {
    res.status(500).json({ error: 'Fetch failed' });
  }
});

// --- PROJECT ROUTES ---

app.get('/api/projects', authenticateToken, async (req, res) => {
  try {
    const projects = await prisma.project.findMany({
      where: { ownerId: req.user.id },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { tasks: true } } },
    });
    res.json(projects);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch projects' });
  }
});

app.post('/api/projects', authenticateToken, async (req, res) => {
  try {
    const title = text(req.body?.title, 120);
    if (!title) return res.status(400).json({ error: 'Please give the project a title.' });
    const description = text(req.body?.description, 1000) ?? null;

    const project = await prisma.project.create({
      data: {
        title,
        description,
        ownerId: req.user.id,
        columns: {
          create: [
            { title: 'To Do', order: 0 },
            { title: 'In Progress', order: 1 },
            { title: 'Done', order: 2 },
          ],
        },
      },
    });
    res.status(201).json(project);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create project' });
  }
});

app.get('/api/projects/:id', authenticateToken, async (req, res) => {
  try {
    // Unknown and someone else's projects both answer 404, so IDs can't be probed.
    if (!(await accessibleProject(req.params.id, req.user.id))) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: {
        columns: {
          orderBy: { order: 'asc' },
          include: {
            tasks: {
              orderBy: { order: 'asc' },
              include: {
                comments: {
                  orderBy: { createdAt: 'asc' },
                  include: { author: { select: { id: true, name: true } } },
                },
              },
            },
          },
        },
      },
    });
    res.json(project);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch project' });
  }
});

// --- BOARD & TASK ROUTES ---

app.post('/api/tasks', authenticateToken, async (req, res) => {
  try {
    const title = text(req.body?.title, 200);
    if (!title) return res.status(400).json({ error: 'Please give the task a title.' });
    const description = text(req.body?.description, 2000) ?? null;
    const { columnId } = req.body ?? {};

    // The column decides the project, so a task can't be slipped into someone else's board.
    const column =
      typeof columnId === 'string'
        ? await prisma.column.findUnique({ where: { id: columnId }, include: { project: true } })
        : null;
    if (!column || column.project.ownerId !== req.user.id) {
      return res.status(404).json({ error: 'Column not found' });
    }

    const order = await prisma.task.count({ where: { columnId } });
    const task = await prisma.task.create({
      data: { title, description, order, columnId, projectId: column.projectId },
    });

    io.to(column.projectId).emit('board-updated');
    res.status(201).json(task);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create task' });
  }
});

app.put('/api/tasks/move', authenticateToken, async (req, res) => {
  try {
    const { taskId, newColumnId, newOrder, columnTasks } = req.body ?? {};
    if (typeof taskId !== 'string' || typeof newColumnId !== 'string' || !Number.isInteger(newOrder) || newOrder < 0) {
      return res.status(400).json({ error: 'Invalid move' });
    }

    const task = await prisma.task.findUnique({ where: { id: taskId }, include: { project: true } });
    if (!task || task.project.ownerId !== req.user.id) {
      return res.status(404).json({ error: 'Task not found' });
    }

    // The target column must belong to the same project as the task.
    const column = await prisma.column.findUnique({ where: { id: newColumnId } });
    if (!column || column.projectId !== task.projectId) {
      return res.status(400).json({ error: 'Invalid column' });
    }

    const orderedIds = Array.isArray(columnTasks)
      ? columnTasks.map((t) => t?.id).filter((id) => typeof id === 'string').slice(0, 500)
      : [];

    // All in one transaction; the "where" clauses only ever touch tasks of this project.
    await prisma.$transaction([
      prisma.task.update({ where: { id: taskId }, data: { columnId: newColumnId, order: newOrder } }),
      ...orderedIds.map((id, index) =>
        prisma.task.updateMany({ where: { id, projectId: task.projectId }, data: { order: index } }),
      ),
    ]);

    io.to(task.projectId).emit('board-updated');
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to move task' });
  }
});

// --- COMMENT ROUTES ---

app.post('/api/tasks/:id/comments', authenticateToken, async (req, res) => {
  try {
    const content = text(req.body?.content, 2000);
    if (!content) return res.status(400).json({ error: 'Comment cannot be empty.' });

    const task = await prisma.task.findUnique({ where: { id: req.params.id }, include: { project: true } });
    if (!task || task.project.ownerId !== req.user.id) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const comment = await prisma.comment.create({
      data: { content, taskId: task.id, authorId: req.user.id },
      include: { author: { select: { name: true, id: true } } },
    });

    io.to(task.projectId).emit('board-updated');
    res.status(201).json(comment);
  } catch (err) {
    res.status(500).json({ error: 'Failed to add comment' });
  }
});

// --- SOCKETS ---

// Every socket must present a valid login token...
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('unauthorized'));
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return next(new Error('unauthorized'));
    socket.user = user;
    next();
  });
});

io.on('connection', (socket) => {
  // ...and may only listen to boards its user can access.
  socket.on('join-project', async (projectId, ack) => {
    try {
      const allowed = Boolean(await accessibleProject(projectId, socket.user.id));
      if (allowed) socket.join(projectId);
      if (typeof ack === 'function') ack({ ok: allowed });
    } catch {
      if (typeof ack === 'function') ack({ ok: false });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
