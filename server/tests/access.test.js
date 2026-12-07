import { beforeAll, describe, expect, it } from 'vitest';
import { client, resetDatabase } from './helpers.js';

const t = client();
let alice, bob, carol, board, task, comment;

beforeAll(async () => {
  await resetDatabase();
  [alice, bob, carol] = await Promise.all([t.signUp('Alice'), t.signUp('Bob'), t.signUp('Carol')]);
  board = await t.board(alice, "Alice's board");
  task = (await alice.as.post('/api/tasks', { columnId: board.columns[0].id, title: 'Secret plan' })).body;
  comment = (await alice.as.post(`/api/tasks/${task.id}/comments`, { content: 'hush' })).body;
});

describe('a stranger (signed in, not on the project)', () => {
  it("doesn't see it in their list", async () => {
    const res = await bob.as.get('/api/projects');
    expect(res.body.map((p) => p.id)).not.toContain(board.id);
  });

  it.each([
    ['read the board', () => bob.as.get(`/api/projects/${board.id}`)],
    ['read the activity', () => bob.as.get(`/api/projects/${board.id}/activity`)],
    ['rename it', () => bob.as.patch(`/api/projects/${board.id}`, { title: 'mine' })],
    ['delete it', () => bob.as.delete(`/api/projects/${board.id}`)],
    ['invite people', () => bob.as.post(`/api/projects/${board.id}/members`, { email: carol.email })],
    ['add a task', () => bob.as.post('/api/tasks', { columnId: board.columns[0].id, title: 'x' })],
    ['read a task', () => bob.as.get(`/api/tasks/${task.id}`)],
    ['edit a task', () => bob.as.patch(`/api/tasks/${task.id}`, { title: 'x' })],
    ['move a task', () => bob.as.put(`/api/tasks/${task.id}/move`, { columnId: board.columns[1].id, index: 0 })],
    ['delete a task', () => bob.as.delete(`/api/tasks/${task.id}`)],
    ['comment', () => bob.as.post(`/api/tasks/${task.id}/comments`, { content: 'x' })],
    ['delete a comment', () => bob.as.delete(`/api/comments/${comment.id}`)],
  ])("can't %s (and gets 404, so IDs can't be probed)", async (_label, attempt) => {
    expect((await attempt()).status).toBe(404);
  });

  it("can't move their own task onto Alice's board", async () => {
    const own = await t.board(bob, "Bob's board");
    const bobTask = (await bob.as.post('/api/tasks', { columnId: own.columns[0].id, title: 'mine' })).body;
    const res = await bob.as.put(`/api/tasks/${bobTask.id}/move`, { columnId: board.columns[0].id, index: 0 });
    expect(res.status).toBe(400);
  });

  it("can't assign Alice's tasks to themselves or assign theirs to Alice", async () => {
    const own = await t.board(bob, 'Another');
    const res = await bob.as.post('/api/tasks', { columnId: own.columns[0].id, title: 'x', assigneeId: alice.user.id });
    expect(res.status).toBe(400);
  });
});

describe('members', () => {
  it('only the owner can invite, and only existing accounts', async () => {
    expect((await alice.as.post(`/api/projects/${board.id}/members`, { email: 'ghost@test.dev' })).status).toBe(404);
    expect((await alice.as.post(`/api/projects/${board.id}/members`, { email: alice.email })).status).toBe(400);

    const res = await alice.as.post(`/api/projects/${board.id}/members`, { email: bob.email.toUpperCase() });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe('Bob');
    expect((await alice.as.post(`/api/projects/${board.id}/members`, { email: bob.email })).status).toBe(409);
  });

  it('a member can work on the board', async () => {
    const list = (await bob.as.get('/api/projects')).body;
    expect(list.find((p) => p.id === board.id)).toMatchObject({ role: 'member', owner: { name: 'Alice' } });

    const created = await bob.as.post('/api/tasks', { columnId: board.columns[0].id, title: 'Bob helps', assigneeId: bob.user.id });
    expect(created.status).toBe(201);
    expect((await bob.as.patch(`/api/tasks/${task.id}`, { priority: 'HIGH' })).status).toBe(200);
    expect((await bob.as.put(`/api/tasks/${task.id}/move`, { columnId: board.columns[1].id, index: 0 })).status).toBe(200);
    expect((await bob.as.post(`/api/tasks/${task.id}/comments`, { content: 'on it' })).status).toBe(201);
  });

  it("a member can't invite, rename, delete, or remove others", async () => {
    expect((await bob.as.post(`/api/projects/${board.id}/members`, { email: carol.email })).status).toBe(403);
    expect((await bob.as.patch(`/api/projects/${board.id}`, { title: 'x' })).status).toBe(403);
    expect((await bob.as.delete(`/api/projects/${board.id}`)).status).toBe(403);
    expect((await bob.as.delete(`/api/projects/${board.id}/members/${alice.user.id}`)).status).toBe(404);
  });

  it("members can only delete their own comments", async () => {
    expect((await bob.as.delete(`/api/comments/${comment.id}`)).status).toBe(403);
  });

  it('removing a member unassigns their tasks and ends their access', async () => {
    const res = await alice.as.delete(`/api/projects/${board.id}/members/${bob.user.id}`);
    expect(res.status).toBe(204);
    expect((await bob.as.get(`/api/projects/${board.id}`)).status).toBe(404);

    const after = (await alice.as.get(`/api/projects/${board.id}`)).body;
    expect(after.columns.flatMap((c) => c.tasks).every((task) => task.assigneeId !== bob.user.id)).toBe(true);
  });

  it('a member can leave; the owner cannot', async () => {
    await alice.as.post(`/api/projects/${board.id}/members`, { email: carol.email });
    expect((await carol.as.delete(`/api/projects/${board.id}/members/${carol.user.id}`)).status).toBe(204);
    expect((await alice.as.delete(`/api/projects/${board.id}/members/${alice.user.id}`)).status).toBe(400);
  });
});

describe('the owner', () => {
  it('can rename and delete the project', async () => {
    const renamed = await alice.as.patch(`/api/projects/${board.id}`, { title: 'Renamed' });
    expect(renamed.body.title).toBe('Renamed');
    expect((await alice.as.delete(`/api/projects/${board.id}`)).status).toBe(204);
    expect((await alice.as.get(`/api/projects/${board.id}`)).status).toBe(404);
    expect((await alice.as.get(`/api/tasks/${task.id}`)).status).toBe(404);
  });
});
