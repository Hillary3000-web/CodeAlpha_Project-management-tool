import { beforeAll, describe, expect, it } from 'vitest';
import { client, prisma, resetDatabase } from './helpers.js';

const t = client();

beforeAll(resetDatabase);

describe('sign-up', () => {
  it('creates an account and returns a session', async () => {
    const res = await t.api.post('/api/auth/register').send({ name: 'Ada', email: 'Ada@Example.com', password: 'long-enough-1' });
    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    // Emails are stored lowercase, and the password hash never leaves the server.
    expect(res.body.user).toEqual({ id: expect.any(String), name: 'Ada', email: 'ada@example.com', isDemo: false });
  });

  it('refuses a duplicate email, whatever its case', async () => {
    const res = await t.api.post('/api/auth/register').send({ name: 'Ada 2', email: 'ADA@example.com', password: 'long-enough-1' });
    expect(res.status).toBe(409);
  });

  it.each([
    [{ name: '', email: 'x@test.dev', password: 'long-enough-1' }, 'Name is required.'],
    [{ name: 'X', email: 'not-an-email', password: 'long-enough-1' }, 'Please enter a valid email address.'],
    [{ name: 'X', email: 'x@test.dev', password: 'short' }, 'Password must be at least 8 characters.'],
  ])('validates input %#', async (body, message) => {
    const res = await t.api.post('/api/auth/register').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(message);
  });

  it('answers malformed JSON with a 400, not a crash', async () => {
    const res = await t.api.post('/api/auth/register').set('Content-Type', 'application/json').send('{"name":');
    expect(res.status).toBe(400);
  });
});

describe('sign-in', () => {
  it('signs in with the right password, ignoring email case', async () => {
    const res = await t.api.post('/api/auth/login').send({ email: 'ADA@example.com', password: 'long-enough-1' });
    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe('Ada');
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await t.api.post('/api/auth/login').send({ email: 'ada@example.com', password: 'nope-nope-1' });
    const unknown = await t.api.post('/api/auth/login').send({ email: 'nobody@example.com', password: 'nope-nope-1' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error).toBe(unknown.body.error);
  });

  it('returns the signed-in user from /me', async () => {
    const user = await t.signUp('Grace');
    const res = await user.as.get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Grace');
  });

  it.each([[undefined], ['Bearer not.a.token'], ['Basic abc']])('rejects a missing or bad token (%s)', async (header) => {
    const req = t.api.get('/api/auth/me');
    if (header) req.set('Authorization', header);
    expect((await req).status).toBe(401);
  });
});

describe('demo account', () => {
  it('creates a ready-made workspace with a teammate', async () => {
    const res = await t.api.post('/api/auth/demo');
    expect(res.status).toBe(201);
    expect(res.body.user.isDemo).toBe(true);

    const demo = t.as(res.body.token);
    const projects = (await demo.get('/api/projects')).body;
    expect(projects).toHaveLength(1);
    expect(projects[0].people.map((p) => p.name)).toEqual(['Demo User', 'Sam Rivera']);

    const board = (await demo.get(`/api/projects/${projects[0].id}`)).body;
    expect(board.columns.map((c) => c.title)).toEqual(['To Do', 'In Progress', 'Done']);
    expect(board.columns.flatMap((c) => c.tasks)).toHaveLength(7);
  });

  it('expires after a day, taking its projects with it', async () => {
    const old = await t.api.post('/api/auth/demo');
    await prisma.user.updateMany({
      where: { isDemo: true },
      data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
    });
    await t.api.post('/api/auth/demo'); // triggers the clean-up
    expect((await t.as(old.body.token).get('/api/auth/me')).status).toBe(401);
    expect(await prisma.user.count({ where: { isDemo: true } })).toBe(2); // the new demo user and teammate
    expect(await prisma.project.count({ where: { owner: { isDemo: true } } })).toBe(1);
  });

  it('cannot be signed into with a password', async () => {
    const res = await t.api.post('/api/auth/demo');
    const login = await t.api.post('/api/auth/login').send({ email: res.body.user.email, password: 'anything-at-all' });
    expect(login.status).toBe(401);
  });
});

describe('health', () => {
  it('reports the database is reachable', async () => {
    const res = await t.api.get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('answers unknown routes with JSON 404', async () => {
    const res = await t.api.get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Not found');
  });
});
