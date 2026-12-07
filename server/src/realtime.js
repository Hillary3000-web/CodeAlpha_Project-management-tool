import { Server } from 'socket.io';
import { config } from './config.js';
import { prisma } from './db.js';
import { isOnProject } from './access.js';
import { verifyToken } from './middleware/auth.js';

const room = (projectId) => `project:${projectId}`;

/**
 * Live updates over Socket.IO. Every socket must be signed in, may only join boards its
 * user can access, and is removed from a board the moment its user loses access.
 *
 * Events sent to clients:
 *   board:changed   { projectId, actorId }  something on the board changed: refetch
 *   board:presence  { projectId, userIds }  who has the board open right now
 *   board:revoked   { projectId }           you were removed, or the project was deleted
 */
export function attachRealtime(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: config.clientOrigins },
  });

  io.use(async (socket, next) => {
    const userId = verifyToken(socket.handshake.auth?.token);
    if (!userId) return next(new Error('unauthorized'));
    socket.data.userId = userId;
    next();
  });

  const broadcastPresence = async (projectId) => {
    const sockets = await io.in(room(projectId)).fetchSockets();
    const userIds = [...new Set(sockets.map((s) => s.data.userId))];
    io.to(room(projectId)).emit('board:presence', { projectId, userIds });
  };

  io.on('connection', (socket) => {
    socket.on('board:join', async (projectId, ack) => {
      const allowed = typeof projectId === 'string' && (await isOnProject(projectId, socket.data.userId).catch(() => false));
      if (allowed) {
        socket.join(room(projectId));
        socket.data.projectId = projectId;
        await broadcastPresence(projectId);
      }
      if (typeof ack === 'function') ack({ ok: allowed });
    });

    socket.on('board:leave', async (projectId) => {
      if (typeof projectId !== 'string') return;
      socket.leave(room(projectId));
      await broadcastPresence(projectId);
    });

    socket.on('disconnect', () => {
      if (socket.data.projectId) broadcastPresence(socket.data.projectId).catch(() => {});
    });
  });

  return {
    io,
    boardChanged(projectId, actorId) {
      io.to(room(projectId)).emit('board:changed', { projectId, actorId });
    },
    projectDeleted(projectId) {
      io.to(room(projectId)).emit('board:revoked', { projectId });
      io.in(room(projectId)).socketsLeave(room(projectId));
    },
    async revoke(projectId, userId) {
      const sockets = await io.in(room(projectId)).fetchSockets();
      for (const socket of sockets) {
        if (socket.data.userId === userId) {
          socket.leave(room(projectId));
          socket.emit('board:revoked', { projectId });
        }
      }
      await broadcastPresence(projectId);
    },
  };
}

// Used by graceful shutdown.
export const disconnectDatabase = () => prisma.$disconnect();
