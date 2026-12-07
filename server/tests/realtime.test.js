import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { attachRealtime } from '../src/realtime.js';
import { client, resetDatabase } from './helpers.js';

let server, url, t, alice, bob, board;
const sockets = [];

const open = (token) =>
  new Promise((resolve) => {
    const socket = connect(url, { auth: { token }, transports: ['websocket'], reconnection: false });
    sockets.push(socket);
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', () => resolve(null));
  });
const join = (socket, projectId) => new Promise((resolve) => socket.emit('board:join', projectId, resolve));
const next = (socket, event) => new Promise((resolve) => socket.once(event, resolve));
const quietFor = (socket, event, ms = 300) =>
  new Promise((resolve) => {
    const fail = () => resolve(false);
    socket.once(event, fail);
    setTimeout(() => {
      socket.off(event, fail);
      resolve(true);
    }, ms);
  });

beforeAll(async () => {
  await resetDatabase();
  const hub = {};
  server = http.createServer(createApp({ realtime: hub }));
  Object.assign(hub, attachRealtime(server));
  await new Promise((resolve) => server.listen(0, resolve));
  url = `http://localhost:${server.address().port}`;
  t = client(server);
  [alice, bob] = await Promise.all([t.signUp('Alice'), t.signUp('Bob')]);
  board = await t.board(alice);
});

afterAll(async () => {
  sockets.forEach((s) => s.close());
  await new Promise((resolve) => server.close(resolve));
});

describe('live updates', () => {
  it('refuses sockets without a valid login', async () => {
    expect(await open(undefined)).toBeNull();
    expect(await open('forged.token.value')).toBeNull();
  });

  it("won't let a stranger listen to a board", async () => {
    const socket = await open(bob.token);
    expect(await join(socket, board.id)).toEqual({ ok: false });
  });

  it('tells everyone on the board when something changes, and who is online', async () => {
    const aliceSocket = await open(alice.token);
    const presence = next(aliceSocket, 'board:presence');
    expect(await join(aliceSocket, board.id)).toEqual({ ok: true });
    expect((await presence).userIds).toEqual([alice.user.id]);

    const changed = next(aliceSocket, 'board:changed');
    await alice.as.post('/api/tasks', { columnId: board.columns[0].id, title: 'Live' });
    expect(await changed).toEqual({ projectId: board.id, actorId: alice.user.id });
  });

  it('lets members in, and shuts them out the moment they are removed', async () => {
    await alice.as.post(`/api/projects/${board.id}/members`, { email: bob.email });
    const bobSocket = await open(bob.token);
    expect(await join(bobSocket, board.id)).toEqual({ ok: true });

    const changed = next(bobSocket, 'board:changed');
    await alice.as.post('/api/tasks', { columnId: board.columns[0].id, title: 'For Bob' });
    await changed;

    const revoked = next(bobSocket, 'board:revoked');
    await alice.as.delete(`/api/projects/${board.id}/members/${bob.user.id}`);
    expect(await revoked).toEqual({ projectId: board.id });

    const silence = quietFor(bobSocket, 'board:changed');
    await alice.as.post('/api/tasks', { columnId: board.columns[0].id, title: 'Not for Bob' });
    expect(await silence).toBe(true);
  });
});
