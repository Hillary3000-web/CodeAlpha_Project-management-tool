import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';

export const keys = {
  projects: ['projects'],
  board: (id) => ['board', id],
  activity: (id) => ['activity', id],
  task: (id) => ['task', id],
};

export const useProjects = () => useQuery({ queryKey: keys.projects, queryFn: () => api('/projects') });

export const useBoard = (id) =>
  useQuery({ queryKey: keys.board(id), queryFn: () => api(`/projects/${id}`), retry: (count, error) => error.status !== 404 && count < 2 });

export const useActivity = (id, enabled) =>
  useQuery({ queryKey: keys.activity(id), queryFn: () => api(`/projects/${id}/activity`), enabled });

export const useTask = (id) =>
  useQuery({ queryKey: keys.task(id), queryFn: () => api(`/tasks/${id}`), enabled: Boolean(id) });

/** Refreshes everything about a board: cards, activity and any open task. */
function useRefreshBoard(projectId) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: keys.board(projectId) });
    qc.invalidateQueries({ queryKey: keys.activity(projectId) });
    qc.invalidateQueries({ queryKey: ['task'] });
    qc.invalidateQueries({ queryKey: keys.projects });
  };
}

/** A mutation that refreshes the board when it settles. */
export function useBoardMutation(projectId, mutationFn, options = {}) {
  const refresh = useRefreshBoard(projectId);
  return useMutation({ mutationFn, ...options, onSettled: (...args) => { options.onSettled?.(...args); refresh(); } });
}

/**
 * Joins the board's live channel: refetches when a teammate changes something, tracks who
 * is online, and calls onRevoked if this user loses access.
 */
export function useLiveBoard(projectId, { onRevoked }) {
  const refresh = useRefreshBoard(projectId);
  const [online, setOnline] = useState([]);

  useEffect(() => {
    const socket = getSocket();
    const join = () => socket.emit('board:join', projectId);
    const onChanged = (event) => event.projectId === projectId && refresh();
    const onPresence = (event) => event.projectId === projectId && setOnline(event.userIds);
    const onRevokedEvent = (event) => event.projectId === projectId && onRevoked();

    socket.on('connect', join); // also re-joins after a reconnect
    socket.on('board:changed', onChanged);
    socket.on('board:presence', onPresence);
    socket.on('board:revoked', onRevokedEvent);
    if (socket.connected) join();

    return () => {
      socket.emit('board:leave', projectId);
      socket.off('connect', join);
      socket.off('board:changed', onChanged);
      socket.off('board:presence', onPresence);
      socket.off('board:revoked', onRevokedEvent);
    };
    // refresh/onRevoked are recreated each render; the subscription only depends on the board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  return online;
}
