import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { client, resetDatabase } from './helpers.js';

const t = client();
let owner, board, todo, doing, done;

const titlesIn = async (column) => {
  const fresh = (await owner.as.get(`/api/projects/${board.id}`)).body;
  return fresh.columns.find((c) => c.id === column.id).tasks.map((task) => task.title);
};
const positionsIn = async (column) => {
  const fresh = (await owner.as.get(`/api/projects/${board.id}`)).body;
  return fresh.columns.find((c) => c.id === column.id).tasks.map((task) => task.position);
};
const add = async (column, title, extra = {}) =>
  (await owner.as.post('/api/tasks', { columnId: column.id, title, ...extra })).body;

beforeAll(async () => {
  await resetDatabase();
  owner = await t.signUp('Owner');
});

beforeEach(async () => {
  board = await t.board(owner);
  [todo, doing, done] = board.columns;
});

describe('creating and editing tasks', () => {
  it('new projects get To Do, In Progress and Done', () => {
    expect(board.columns.map((c) => c.title)).toEqual(['To Do', 'In Progress', 'Done']);
  });

  it('creates tasks at the end of the column with sensible defaults', async () => {
    await add(todo, 'First');
    const second = await add(todo, '  Second  ');
    expect(second).toMatchObject({ title: 'Second', priority: 'MEDIUM', position: 1, dueDate: null, assignee: null });
  });

  it('saves priority, due date, description and assignee', async () => {
    const task = await add(todo, 'Ship it');
    const res = await owner.as.patch(`/api/tasks/${task.id}`, {
      priority: 'URGENT',
      dueDate: '2026-12-31',
      description: 'Before the holidays',
      assigneeId: owner.user.id,
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      priority: 'URGENT',
      dueDate: '2026-12-31T00:00:00.000Z',
      description: 'Before the holidays',
      assignee: { id: owner.user.id, name: 'Owner' },
    });

    const cleared = await owner.as.patch(`/api/tasks/${task.id}`, { dueDate: null, assigneeId: null, description: '' });
    expect(cleared.body).toMatchObject({ dueDate: null, assigneeId: null, description: null });
  });

  it.each([
    [{ title: '' }, 'Task title is required.'],
    [{ priority: 'CRITICAL' }, undefined],
    [{ dueDate: 'tomorrow' }, 'Due date must be a date like 2026-12-31.'],
    [{}, 'Nothing to update.'],
  ])('rejects invalid edits %#', async (body, message) => {
    const task = await add(todo, 'Valid');
    const res = await owner.as.patch(`/api/tasks/${task.id}`, body);
    expect(res.status).toBe(400);
    if (message) expect(res.body.error).toBe(message);
  });

  it('returns a task with its comments in order', async () => {
    const task = await add(todo, 'Discuss');
    await owner.as.post(`/api/tasks/${task.id}/comments`, { content: 'first' });
    await owner.as.post(`/api/tasks/${task.id}/comments`, { content: 'second' });
    const res = await owner.as.get(`/api/tasks/${task.id}`);
    expect(res.body.comments.map((c) => c.content)).toEqual(['first', 'second']);
    expect(res.body.comments[0].author.name).toBe('Owner');
  });
});

describe('moving tasks', () => {
  it('reorders within a column', async () => {
    const [a] = [await add(todo, 'A'), await add(todo, 'B'), await add(todo, 'C')];
    await owner.as.put(`/api/tasks/${a.id}/move`, { columnId: todo.id, index: 2 });
    expect(await titlesIn(todo)).toEqual(['B', 'C', 'A']);
    expect(await positionsIn(todo)).toEqual([0, 1, 2]);
  });

  it('moves between columns and closes the gap it leaves', async () => {
    await add(todo, 'A');
    const b = await add(todo, 'B');
    await add(todo, 'C');
    await add(doing, 'X');
    await owner.as.put(`/api/tasks/${b.id}/move`, { columnId: doing.id, index: 0 });
    expect(await titlesIn(todo)).toEqual(['A', 'C']);
    expect(await positionsIn(todo)).toEqual([0, 1]);
    expect(await titlesIn(doing)).toEqual(['B', 'X']);
    expect(await positionsIn(doing)).toEqual([0, 1]);
  });

  it('clamps an index past the end to the last place', async () => {
    const a = await add(todo, 'A');
    await add(done, 'Z');
    await owner.as.put(`/api/tasks/${a.id}/move`, { columnId: done.id, index: 99 });
    expect(await titlesIn(done)).toEqual(['Z', 'A']);
  });

  it('keeps a valid order when many moves happen at once', async () => {
    const tasks = [];
    for (const title of ['1', '2', '3', '4', '5']) tasks.push(await add(todo, title));
    await Promise.all(tasks.map((task, i) => owner.as.put(`/api/tasks/${task.id}/move`, { columnId: i % 2 ? doing.id : done.id, index: 0 })));
    const all = [...(await positionsIn(todo)), ...(await positionsIn(doing)), ...(await positionsIn(done))];
    expect(all).toHaveLength(5);
    expect(await positionsIn(doing)).toEqual([0, 1]);
    expect(await positionsIn(done)).toEqual([0, 1, 2]);
  });

  it('deleting a task closes the gap', async () => {
    await add(todo, 'A');
    const b = await add(todo, 'B');
    await add(todo, 'C');
    expect((await owner.as.delete(`/api/tasks/${b.id}`)).status).toBe(204);
    expect(await titlesIn(todo)).toEqual(['A', 'C']);
    expect(await positionsIn(todo)).toEqual([0, 1]);
  });
});

describe('activity feed', () => {
  it('records what happened, newest first', async () => {
    const task = await add(todo, 'Write tests');
    await owner.as.put(`/api/tasks/${task.id}/move`, { columnId: done.id, index: 0 });
    const res = await owner.as.get(`/api/projects/${board.id}/activity`);
    expect(res.body.map((a) => a.message)).toEqual([
      'moved “Write tests” to Done',
      'added “Write tests” to To Do',
      'created the project',
    ]);
    expect(res.body[0].actor.name).toBe('Owner');
  });
});

describe('project list', () => {
  it('shows task and done counts', async () => {
    const a = await add(todo, 'A');
    await add(todo, 'B');
    await owner.as.put(`/api/tasks/${a.id}/move`, { columnId: done.id, index: 0 });
    const project = (await owner.as.get('/api/projects')).body.find((p) => p.id === board.id);
    expect(project).toMatchObject({ taskCount: 2, doneCount: 1, role: 'owner' });
  });
});
