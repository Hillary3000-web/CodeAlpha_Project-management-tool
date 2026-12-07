import { Router } from 'express';
import { prisma } from '../db.js';
import { accessWhere, logActivity, requireOwner, requireProject } from '../access.js';
import { badRequest, conflict, notFound } from '../errors.js';
import { validateBody } from '../middleware/validate.js';
import { inviteSchema, projectSchema, projectUpdateSchema } from '../schemas.js';

const person = { select: { id: true, name: true, email: true } };

export const DEFAULT_COLUMNS = ['To Do', 'In Progress', 'Done'];

export function projectsRouter() {
  const router = Router();

  // Projects the user owns or was added to, newest first.
  router.get('/', async (req, res) => {
    const projects = await prisma.project.findMany({
      where: accessWhere(req.userId),
      orderBy: { updatedAt: 'desc' },
      include: {
        owner: { select: { id: true, name: true } },
        members: { include: { user: { select: { id: true, name: true } } } },
        _count: { select: { tasks: true } },
      },
    });
    const doneCounts = await prisma.task.groupBy({
      by: ['projectId'],
      where: { projectId: { in: projects.map((p) => p.id) }, column: { title: 'Done' } },
      _count: { _all: true },
    });
    const done = new Map(doneCounts.map((row) => [row.projectId, row._count._all]));

    res.json(
      projects.map(({ members, _count, ...project }) => ({
        ...project,
        role: project.ownerId === req.userId ? 'owner' : 'member',
        people: [project.owner, ...members.map((m) => m.user)],
        taskCount: _count.tasks,
        doneCount: done.get(project.id) ?? 0,
      })),
    );
  });

  router.post('/', validateBody(projectSchema), async (req, res) => {
    const project = await prisma.project.create({
      data: {
        title: req.body.title,
        description: req.body.description ?? null,
        ownerId: req.userId,
        columns: { create: DEFAULT_COLUMNS.map((title, position) => ({ title, position })) },
      },
    });
    await logActivity(project.id, req.userId, 'created the project');
    res.status(201).json(project);
  });

  // The whole board: people, columns and task cards.
  router.get('/:id', async (req, res) => {
    const { role } = await requireProject(req.params.id, req.userId);
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: {
        owner: person,
        members: { orderBy: { createdAt: 'asc' }, include: { user: person } },
        columns: {
          orderBy: { position: 'asc' },
          include: {
            tasks: {
              orderBy: { position: 'asc' },
              include: {
                assignee: { select: { id: true, name: true } },
                _count: { select: { comments: true } },
              },
            },
          },
        },
      },
    });
    const { members, ...rest } = project;
    res.json({ ...rest, role, members: members.map((m) => m.user) });
  });

  router.patch('/:id', validateBody(projectUpdateSchema), async (req, res) => {
    await requireOwner(req.params.id, req.userId, 'rename the project');
    const project = await prisma.project.update({ where: { id: req.params.id }, data: req.body });
    req.app.locals.realtime.boardChanged(project.id, req.userId);
    res.json(project);
  });

  router.delete('/:id', async (req, res) => {
    await requireOwner(req.params.id, req.userId, 'delete the project');
    await prisma.project.delete({ where: { id: req.params.id } });
    req.app.locals.realtime.projectDeleted(req.params.id);
    res.status(204).end();
  });

  router.get('/:id/activity', async (req, res) => {
    await requireProject(req.params.id, req.userId);
    const activity = await prisma.activity.findMany({
      where: { projectId: req.params.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { actor: { select: { id: true, name: true } } },
    });
    res.json(activity);
  });

  // --- Members ---

  // The owner adds a teammate who already has an account.
  router.post('/:id/members', validateBody(inviteSchema), async (req, res) => {
    const { project } = await requireOwner(req.params.id, req.userId, 'invite people');
    const user = await prisma.user.findUnique({ where: { email: req.body.email } });
    if (!user) throw notFound('No ProjectSync account uses that email. Ask them to sign up first.');
    if (user.id === project.ownerId) throw badRequest('You already own this project.');

    const existing = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: project.id, userId: user.id } },
    });
    if (existing) throw conflict(`${user.name} is already on this project.`);

    await prisma.projectMember.create({ data: { projectId: project.id, userId: user.id } });
    await logActivity(project.id, req.userId, `invited ${user.name}`);
    req.app.locals.realtime.boardChanged(project.id, req.userId);
    res.status(201).json({ id: user.id, name: user.name, email: user.email });
  });

  // The owner removes a member, or a member leaves.
  router.delete('/:id/members/:userId', async (req, res) => {
    const { project, role } = await requireProject(req.params.id, req.userId);
    const { userId } = req.params;
    const leaving = userId === req.userId;
    if (role !== 'owner' && !leaving) throw notFound('Member not found');
    if (userId === project.ownerId) throw badRequest('The owner can’t leave their own project.');

    const member = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: project.id, userId } },
      include: { user: { select: { name: true } } },
    });
    if (!member) throw notFound('Member not found');

    await prisma.$transaction([
      prisma.projectMember.delete({ where: { id: member.id } }),
      // Their tasks go back to "unassigned" on this board.
      prisma.task.updateMany({ where: { projectId: project.id, assigneeId: userId }, data: { assigneeId: null } }),
    ]);
    await logActivity(project.id, req.userId, leaving ? 'left the project' : `removed ${member.user.name}`);

    const realtime = req.app.locals.realtime;
    await realtime.revoke(project.id, userId);
    realtime.boardChanged(project.id, req.userId);
    res.status(204).end();
  });

  return router;
}
