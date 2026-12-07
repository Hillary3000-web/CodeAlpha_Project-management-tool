import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from './db.js';

const day = 24 * 60 * 60 * 1000;
const inDays = (n) => {
  const date = new Date(Date.now() + n * day);
  date.setUTCHours(0, 0, 0, 0);
  return date;
};

// Demo accounts can't be signed into with a password: the hash is of a random secret.
const unusableHash = () => bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);

const demoEmail = (label) => `${label}-${crypto.randomBytes(5).toString('hex')}@demo.projectsync.app`;

/** Demo workspaces last a day; their projects, tasks and comments go with them (cascade). */
export const DEMO_LIFETIME_MS = day;

export function deleteExpiredDemos(now = Date.now()) {
  return prisma.user.deleteMany({ where: { isDemo: true, createdAt: { lt: new Date(now - DEMO_LIFETIME_MS) } } });
}

/**
 * Creates a demo user who owns a realistic board shared with a teammate, so a visitor sees
 * every feature (assignees, priorities, due dates, comments, activity) without signing up.
 */
export async function createDemoWorkspace() {
  const [hashA, hashB] = await Promise.all([unusableHash(), unusableHash()]);

  return prisma.$transaction(async (tx) => {
    const you = await tx.user.create({
      data: { name: 'Demo User', email: demoEmail('you'), passwordHash: hashA, isDemo: true },
    });
    const sam = await tx.user.create({
      data: { name: 'Sam Rivera', email: demoEmail('sam'), passwordHash: hashB, isDemo: true },
    });

    const project = await tx.project.create({
      data: {
        title: 'Website relaunch',
        description: 'Everything we need to ship the new marketing site by the end of the month.',
        ownerId: you.id,
        members: { create: { userId: sam.id } },
        columns: {
          create: [
            { title: 'To Do', position: 0 },
            { title: 'In Progress', position: 1 },
            { title: 'Done', position: 2 },
          ],
        },
      },
      include: { columns: { orderBy: { position: 'asc' } } },
    });
    const [todo, doing, done] = project.columns;

    const tasks = [
      [todo, 'Write launch announcement', 'Blog post and newsletter copy. Keep it under 600 words.', 'MEDIUM', 5, you],
      [todo, 'Set up analytics dashboard', 'Track sign-ups and page speed from day one.', 'LOW', 9, sam],
      [todo, 'Plan launch-day social posts', null, 'LOW', null, null],
      [doing, 'Fix checkout bug on mobile Safari', 'The pay button does nothing on iOS 18. Reproducible on a real iPhone.', 'URGENT', 1, sam],
      [doing, 'Design new pricing page', 'Three tiers, monthly or yearly toggle.', 'HIGH', 3, you],
      [done, 'Choose the hosting provider', null, 'MEDIUM', -4, sam],
      [done, 'Kick-off meeting', 'Agreed on scope and launch date.', 'LOW', -7, you],
    ];

    const positions = new Map();
    const created = [];
    for (const [column, title, description, priority, due, assignee] of tasks) {
      const position = positions.get(column.id) ?? 0;
      positions.set(column.id, position + 1);
      created.push(
        await tx.task.create({
          data: {
            title,
            description,
            priority,
            dueDate: due === null ? null : inDays(due),
            position,
            columnId: column.id,
            projectId: project.id,
            assigneeId: assignee?.id ?? null,
            createdById: you.id,
          },
        }),
      );
    }

    const bug = created[3];
    await tx.comment.createMany({
      data: [
        { taskId: bug.id, authorId: sam.id, content: 'Found it: the button is covered by the cookie banner on small screens.', createdAt: new Date(Date.now() - 50 * 60 * 1000) },
        { taskId: bug.id, authorId: you.id, content: 'Nice catch! Can we ship the fix today?', createdAt: new Date(Date.now() - 30 * 60 * 1000) },
        { taskId: bug.id, authorId: sam.id, content: 'Yes, pull request is up for review.', createdAt: new Date(Date.now() - 10 * 60 * 1000) },
      ],
    });

    const ago = (minutes) => new Date(Date.now() - minutes * 60 * 1000);
    await tx.activity.createMany({
      data: [
        { projectId: project.id, actorId: you.id, message: 'created the project', createdAt: ago(60 * 24 * 7) },
        { projectId: project.id, actorId: you.id, message: 'invited Sam Rivera', createdAt: ago(60 * 24 * 7 - 5) },
        { projectId: project.id, actorId: sam.id, message: 'moved “Choose the hosting provider” to Done', createdAt: ago(60 * 24 * 4) },
        { projectId: project.id, actorId: sam.id, message: 'commented on “Fix checkout bug on mobile Safari”', createdAt: ago(10) },
      ],
    });

    return you;
  });
}
