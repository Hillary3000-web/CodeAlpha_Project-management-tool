import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useBoardMutation } from '../../hooks/queries';
import Avatar from '../ui/Avatar';
import Button from '../ui/Button';
import Dialog from '../ui/Dialog';
import { inputClass } from '../ui/Field';

export default function ShareDialog({ open, onClose, board, onlineIds }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const isOwner = board.role === 'owner';

  const invite = useBoardMutation(board.id, () => api(`/projects/${board.id}/members`, { method: 'POST', body: { email } }), {
    onSuccess: (member) => {
      toast.success(`${member.name} can now work on this board`);
      setEmail('');
    },
    onError: (err) => toast.error(err.message),
  });
  const remove = useBoardMutation(board.id, (userId) => api(`/projects/${board.id}/members/${userId}`, { method: 'DELETE' }), {
    onSuccess: (_data, userId) => {
      if (userId === user.id) {
        toast.success(`You left ${board.title}`);
        navigate('/');
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const people = [{ ...board.owner, role: 'Owner' }, ...board.members.map((m) => ({ ...m, role: 'Member' }))];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Share board"
      description={isOwner ? 'People you add can create, edit and move tasks.' : 'Only the owner can invite or remove people.'}
    >
      {isOwner && (
        <form
          className="flex gap-2 px-6 pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim()) invite.mutate();
          }}
        >
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Teammate’s email"
            aria-label="Teammate’s email"
            className={`${inputClass} h-9`}
          />
          <Button type="submit" variant="primary" loading={invite.isPending} disabled={!email.trim()}>
            Invite
          </Button>
        </form>
      )}
      {isOwner && <p className="px-6 pt-2 text-xs text-faint">They need a ProjectSync account first.</p>}

      <ul className="scroll-thin mt-4 max-h-80 overflow-y-auto px-3 pb-4">
        {people.map((person) => (
          <li key={person.id} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-sunken/60">
            <Avatar user={person} online={onlineIds.includes(person.id)} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {person.name} {person.id === user.id && <span className="font-normal text-faint">(you)</span>}
              </p>
              <p className="truncate text-xs text-muted">{person.email}</p>
            </div>
            {person.role === 'Member' && (isOwner || person.id === user.id) ? (
              <Button
                size="sm"
                variant="danger-ghost"
                loading={remove.isPending && remove.variables === person.id}
                onClick={() => remove.mutate(person.id)}
              >
                {person.id === user.id ? 'Leave' : 'Remove'}
              </Button>
            ) : (
              <span className="text-xs text-faint">{person.role}</span>
            )}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
