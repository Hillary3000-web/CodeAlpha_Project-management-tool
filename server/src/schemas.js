import { z } from 'zod';

const text = (label, max) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} must be ${max} characters or fewer.`);

const optionalText = (label, max) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .transform((value) => value || null)
    .nullish();

const email = z
  .string({ error: 'Email is required.' })
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email('Please enter a valid email address.'));

const id = z.string().min(1).max(64);

export const registerSchema = z.object({
  name: text('Name', 80),
  email,
  // bcrypt only uses the first 72 bytes of a password.
  password: z
    .string({ error: 'Password is required.' })
    .min(8, 'Password must be at least 8 characters.')
    .max(72, 'Password must be 72 characters or fewer.'),
});

export const loginSchema = z.object({
  email,
  password: z.string({ error: 'Password is required.' }).min(1, 'Password is required.').max(200),
});

export const projectSchema = z.object({
  title: text('Project name', 120),
  description: optionalText('Description', 1000),
});

export const projectUpdateSchema = projectSchema.partial();

export const inviteSchema = z.object({ email });

export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

const dueDate = z.iso
  .date('Due date must be a date like 2026-12-31.')
  .transform((value) => new Date(`${value}T00:00:00.000Z`))
  .nullish();

export const taskCreateSchema = z.object({
  columnId: id,
  title: text('Task title', 200),
  description: optionalText('Description', 5000),
  priority: z.enum(PRIORITIES).optional(),
  dueDate,
  assigneeId: id.nullish(),
});

export const taskUpdateSchema = z
  .object({
    title: text('Task title', 200),
    description: optionalText('Description', 5000),
    priority: z.enum(PRIORITIES),
    dueDate,
    assigneeId: id.nullish(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update.');

export const taskMoveSchema = z.object({
  columnId: id,
  index: z.number().int().min(0).max(10_000),
});

export const commentSchema = z.object({ content: text('Comment', 2000) });
