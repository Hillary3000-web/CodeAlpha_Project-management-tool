import { Router } from 'express';
import { prisma } from '../db.js';
import { isOnProject, logActivity, requireProject, requireTask } from '../access.js';
import { badRequest, forbidden, notFound } from '../errors.js';
import { validateBody } from '../middleware/validate.js';
import { commentSchema, taskCreateSchema, taskMoveSchema, taskUpdateSchema } from '../schemas.js';

const quote = (title) => `“${title.length > 60 ? `${title.slice(0, 57)}…` : title}”`;

async function checkAssignee(projectId, assigneeId) {
  if (assigneeId && !(await isOnProject(projectId, assigneeId))) {
    throw badRequest('Tasks can only be assigned to people on this project.');
  }
}

/**
 * Serialises changes to one board's card order: concurrent moves on the same board wait
 * for each other instead of both computing positions from the same stale list.
 */
const lockBoard = (tx, projectId) => tx.$queryRaw`SELECT id FROM "Project" WHERE id = ${projectId} FOR UPDATE`;

/** Rewrites positions 0..n-1 for the given ordered tasks, only where they changed. */
const renumber = (tx, tasks, columnId) =>
  Promise.all(
    tasks.map((task, position) =>
      task.position === position && task.columnId === columnId
        ? null
        : tx.task.update({ where: { id: task.id }, data: { position, columnId } }),
    ),
  );

export function tasksRouter() {
  const router = Router();

  router.post('/', validateBody(taskCreateSchema), async (req, res) => {
    const { columnId, assigneeId, ...fields } = req.body;
    // The column decides the project, so a task can't be slipped onto someone else's board.
    const column = await prisma.column.findUnique({ where: { id: columnId } });
    if (!column) throw notFound('Column not found');
    await requireProject(column.projectId, req.userId).catch(() => {
      throw notFound('Column not found');
    });
    await checkAssignee(column.projectId, assigneeId);

    const task = await prisma.$transaction(async (tx) => {
      await lockBoard(tx, column.projectId);
      return tx.task.create({
        data: {
          ...fields,
          assigneeId: assigneeId ?? null,
          columnId,
          projectId: column.projectId,
          position: await tx.task.count({ where: { columnId } }),
          createdById: req.userId,
        },
        include: { assignee: { select: { id: true, name: true } } },
      });
    });
    await logActivity(column.projectId, req.userId, `added ${quote(task.title)} to ${column.title}`);
    req.app.locals.realtime.boardChanged(column.projectId, req.userId);
    res.status(201).json(task);
  });

  // One task with its comments, for the task panel.
  router.get('/:id', async (req, res) => {
    await requireTask(req.params.id, req.userId);
    const task = await prisma.task.findUnique({
      where: { id: req.params.id },
      include: {
        column: { select: { id: true, title: true } },
        assignee: { select: { id: true, name: true } },
        createdBy: { select: { id: true, name: true } },
        comments: {
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { id: true, name: true } } },
        },
      },
    });
    res.json(task);
  });

  router.patch('/:id', validateBody(taskUpdateSchema), async (req, res) => {
    const current = await requireTask(req.params.id, req.userId);
    if ('assigneeId' in req.body) await checkAssignee(current.projectId, req.body.assigneeId);

    const task = await prisma.task.update({
      where: { id: current.id },
      data: req.body,
      include: { assignee: { select: { id: true, name: true } } },
    });

    if ('assigneeId' in req.body && req.body.assigneeId !== current.assigneeId) {
      await logActivity(
        task.projectId,
        req.userId,
        task.assignee ? `assigned ${quote(task.title)} to ${task.assignee.name}` : `unassigned ${quote(task.title)}`,
      );
    } else {
      await logActivity(task.projectId, req.userId, `updated ${quote(task.title)}`);
    }
    req.app.locals.realtime.boardChanged(task.projectId, req.userId);
    res.json(task);
  });

  // Moves a task to a column and index. The server works out every position, so
  // concurrent drags by teammates can't corrupt the order.
  router.put('/:id/move', validateBody(taskMoveSchema), async (req, res) => {
    const task = await requireTask(req.params.id, req.userId);
    const { columnId, index } = req.body;

    const target = await prisma.column.findUnique({ where: { id: columnId } });
    if (!target || target.projectId !== task.projectId) throw badRequest('That column is not on this board.');

    const fromColumnId = await prisma.$transaction(async (tx) => {
      await lockBoard(tx, task.projectId);
      // Re-read after taking the lock: a teammate may have moved or deleted it meanwhile.
      const current = await tx.task.findUnique({ where: { id: task.id } });
      if (!current) throw notFound('Task not found');

      const ordered = (id) =>
        tx.task.findMany({ where: { columnId: id, NOT: { id: current.id } }, orderBy: { position: 'asc' } });

      const destination = await ordered(columnId);
      destination.splice(Math.min(index, destination.length), 0, current);
      await renumber(tx, destination, columnId);

      if (current.columnId !== columnId) await renumber(tx, await ordered(current.columnId), current.columnId);
      return current.columnId;
    });

    if (fromColumnId !== columnId) {
      await logActivity(task.projectId, req.userId, `moved ${quote(task.title)} to ${target.title}`);
    }
    req.app.locals.realtime.boardChanged(task.projectId, req.userId);
    res.json({ ok: true });
  });

  router.delete('/:id', async (req, res) => {
    const task = await requireTask(req.params.id, req.userId);
    await prisma.$transaction(async (tx) => {
      await lockBoard(tx, task.projectId);
      await tx.task.delete({ where: { id: task.id } });
      const rest = await tx.task.findMany({ where: { columnId: task.columnId }, orderBy: { position: 'asc' } });
      await renumber(tx, rest, task.columnId);
    });
    await logActivity(task.projectId, req.userId, `deleted ${quote(task.title)}`);
    req.app.locals.realtime.boardChanged(task.projectId, req.userId);
    res.status(204).end();
  });

  // --- Comments ---

  router.post('/:id/comments', validateBody(commentSchema), async (req, res) => {
    const task = await requireTask(req.params.id, req.userId);
    const comment = await prisma.comment.create({
      data: { content: req.body.content, taskId: task.id, authorId: req.userId },
      include: { author: { select: { id: true, name: true } } },
    });
    await logActivity(task.projectId, req.userId, `commented on ${quote(task.title)}`);
    req.app.locals.realtime.boardChanged(task.projectId, req.userId);
    res.status(201).json(comment);
  });

  return router;
}

export function commentsRouter() {
  const router = Router();

  // Authors can delete their own comments.
  router.delete('/:id', async (req, res) => {
    const comment = await prisma.comment.findUnique({ where: { id: req.params.id }, include: { task: true } });
    if (!comment || !(await isOnProject(comment.task.projectId, req.userId))) throw notFound('Comment not found');
    if (comment.authorId !== req.userId) throw forbidden('You can only delete your own comments.');
    await prisma.comment.delete({ where: { id: comment.id } });
    req.app.locals.realtime.boardChanged(comment.task.projectId, req.userId);
    res.status(204).end();
  });

  return router;
}
