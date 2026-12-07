import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { keys } from '../../hooks/queries';
import Button from '../ui/Button';
import Dialog from '../ui/Dialog';
import Field from '../ui/Field';

/** Owner-only: rename the project, change its description, or delete it. */
export default function ProjectSettings({ open, onClose, board }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [title, setTitle] = useState(board.title);
  const [description, setDescription] = useState(board.description ?? '');
  const [confirmText, setConfirmText] = useState('');

  const save = useMutation({
    mutationFn: () => api(`/projects/${board.id}`, { method: 'PATCH', body: { title, description } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.board(board.id) });
      qc.invalidateQueries({ queryKey: keys.projects });
      toast.success('Project updated');
      onClose();
    },
    onError: (err) => toast.error(err.message),
  });

  const remove = useMutation({
    mutationFn: () => api(`/projects/${board.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.removeQueries({ queryKey: keys.board(board.id) });
      qc.invalidateQueries({ queryKey: keys.projects });
      toast.success(`Deleted ${board.title}`);
      navigate('/');
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <Dialog open={open} onClose={onClose} title="Project settings">
      <form
        className="space-y-4 px-6 pt-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) save.mutate();
        }}
      >
        <Field label="Name" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
        <Field label="Description" multiline value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={save.isPending} disabled={!title.trim()}>
            Save
          </Button>
        </div>
      </form>

      <div className="mx-6 mt-6 mb-6 rounded-xl border border-danger/30 p-4">
        <h3 className="text-sm font-semibold text-danger">Delete project</h3>
        <p className="mt-1 text-xs text-muted">
          This removes every task, comment and member. It can’t be undone. Type <strong className="text-ink">{board.title}</strong> to confirm.
        </p>
        <div className="mt-3 flex gap-2">
          <input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            aria-label="Type the project name to confirm"
            className="h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm focus:border-danger focus:outline-none"
          />
          <Button variant="danger" disabled={confirmText !== board.title} loading={remove.isPending} onClick={() => remove.mutate()}>
            Delete
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
