import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db.js';

export { prisma };

/** Empties every table, so each test file starts from nothing. */
export async function resetDatabase() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Activity", "Comment", "Task", "Column", "ProjectMember", "Project", "User" CASCADE',
  );
}

let counter = 0;

/** A small client bound to one app, with helpers for the common steps. */
export function client(app = createApp()) {
  const api = request(app);
  const as = (token) => ({
    get: (url) => api.get(url).set('Authorization', `Bearer ${token}`),
    post: (url, body) => api.post(url).set('Authorization', `Bearer ${token}`).send(body),
    patch: (url, body) => api.patch(url).set('Authorization', `Bearer ${token}`).send(body),
    put: (url, body) => api.put(url).set('Authorization', `Bearer ${token}`).send(body),
    delete: (url) => api.delete(url).set('Authorization', `Bearer ${token}`),
  });

  return {
    api,
    as,
    async signUp(name = 'User') {
      counter += 1;
      const email = `${name.toLowerCase().replace(/\s+/g, '.')}.${counter}@test.dev`;
      const res = await api.post('/api/auth/register').send({ name, email, password: 'correct-horse-1' });
      if (res.status !== 201) throw new Error(`sign-up failed: ${res.status} ${JSON.stringify(res.body)}`);
      return { ...res.body, email, as: as(res.body.token) };
    },
    /** Creates a project for `owner` and returns its board. */
    async board(owner, title = 'Board') {
      const created = await owner.as.post('/api/projects', { title });
      const board = await owner.as.get(`/api/projects/${created.body.id}`);
      return board.body;
    },
  };
}
