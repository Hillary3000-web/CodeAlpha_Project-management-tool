import { prisma } from './db.js';
import { forbidden, notFound } from './errors.js';

/** Who may open a project: its owner and the members the owner added. */
export const accessWhere = (userId) => ({
  OR: [{ ownerId: userId }, { members: { some: { userId } } }],
});

/**
 * Loads a project the user can access, with their role.
 * Unknown projects and other people's projects both answer 404, so IDs can't be probed.
 */
export async function requireProject(projectId, userId) {
  const project =
    typeof projectId === 'string'
      ? await prisma.project.findFirst({ where: { id: projectId, ...accessWhere(userId) } })
      : null;
  if (!project) throw notFound('Project not found');
  return { project, role: project.ownerId === userId ? 'owner' : 'member' };
}

export async function requireOwner(projectId, userId, action) {
  const access = await requireProject(projectId, userId);
  if (access.role !== 'owner') throw forbidden(`Only the project owner can ${action}.`);
  return access;
}

/** Loads a task the user can access (through its project). */
export async function requireTask(taskId, userId) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, project: accessWhere(userId) },
  });
  if (!task) throw notFound('Task not found');
  return task;
}

/** True when the user is the owner or a member of the project. */
export async function isOnProject(projectId, userId) {
  if (!userId) return false;
  const count = await prisma.project.count({ where: { id: projectId, ...accessWhere(userId) } });
  return count > 0;
}

/** Records a line in the project's activity feed. */
export const logActivity = (projectId, actorId, message) =>
  prisma.activity.create({ data: { projectId, actorId, message: message.slice(0, 300) } });
