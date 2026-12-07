import { useState } from 'react';
import clsx from 'clsx';
import { toast } from 'sonner';
import { CalendarDays, Columns3, Flag, Send, Trash2, User, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { dateInputValue, PRIORITY, PRIORITY_ORDER, timeAgo } from '../../lib/format';
import { useBoardMutation, useTask } from '../../hooks/queries';
import Avatar from '../ui/Avatar';
import Button from '../ui/Button';
import Dialog from '../ui/Dialog';
import Spinner from '../ui/Spinner';
import { inputClass } from '../ui/Field';

const selectClass = clsx(inputClass, 'h-9 cursor-pointer appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-8');
const chevron = {
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238d91a0' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
};

function Row({ icon: Icon, label, children }) {
  return (
    <div className="grid grid-cols-[120px_1fr] items-center gap-3">
      <span className="flex items-center gap-2 text-[13px] text-muted">
        <Icon className="size-4" /> {label}
      </span>
      {children}
    </div>
  );
}

/** Editable title and description: they save when you leave the field. */
function EditableText({ value, onSave, multiline, placeholder, className, maxLength }) {
  const [draft, setDraft] = useState(value ?? '');
  const [lastValue, setLastValue] = useState(value);
  // Take updates from teammates, unless the field is being edited.
  if (value !== lastValue) {
    setLastValue(value);
    setDraft(value ?? '');
  }
  const Control = multiline ? 'textarea' : 'input';
  const commit = () => {
    const next = draft.trim();
    if (next === (value ?? '').trim()) return;
    if (!multiline && !next) return setDraft(value);
    onSave(next);
  };
  return (
    <Control
      value={draft}
      maxLength={maxLength}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (!multiline && e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setDraft(value ?? '');
          e.stopPropagation();
          e.currentTarget.blur();
        }
      }}
      className={clsx(
        'w-full rounded-lg border border-transparent bg-transparent px-2 -mx-2 transition-colors hover:bg-sunken focus:border-line focus:bg-surface focus:outline-none',
        multiline && 'min-h-28 resize-y py-2 text-sm leading-relaxed',
        className,
      )}
    />
  );
}

function Comments({ task, projectId }) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const add = useBoardMutation(projectId, () => api(`/tasks/${task.id}/comments`, { method: 'POST', body: { content: text } }), {
    onSuccess: () => setText(''),
    onError: (err) => toast.error(err.message),
  });
  const remove = useBoardMutation(projectId, (id) => api(`/comments/${id}`, { method: 'DELETE' }), {
    onError: (err) => toast.error(err.message),
  });

  return (
    <section className="mt-8">
      <h3 className="text-[13px] font-semibold">Comments {task.comments.length > 0 && <span className="text-faint">· {task.comments.length}</span>}</h3>
      <ol className="mt-4 space-y-4">
        {task.comments.map((comment) => (
          <li key={comment.id} className="group flex gap-3">
            <Avatar user={comment.author} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-xs">
                <span className="font-semibold">{comment.author?.name ?? 'Deleted user'}</span>
                <span className="ml-2 text-faint">{timeAgo(comment.createdAt)}</span>
                {comment.author?.id === user.id && (
                  <button
                    onClick={() => remove.mutate(comment.id)}
                    className="ml-2 text-faint opacity-0 group-hover:opacity-100 hover:text-danger focus:opacity-100"
                  >
                    Delete
                  </button>
                )}
              </p>
              <p className="mt-1 text-sm leading-relaxed break-words whitespace-pre-wrap">{comment.content}</p>
            </div>
          </li>
        ))}
      </ol>
      <form
        className="mt-5 flex items-start gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) add.mutate();
        }}
      >
        <Avatar user={user} size="sm" />
        <div className="relative flex-1">
          <textarea
            rows={2}
            value={text}
            maxLength={2000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim()) add.mutate();
            }}
            placeholder="Write a comment…  (Ctrl + Enter to send)"
            className={clsx(inputClass, 'resize-none py-2 pr-11')}
          />
          <Button type="submit" variant="primary" size="icon" className="absolute right-1.5 bottom-2" loading={add.isPending} disabled={!text.trim()} aria-label="Send comment">
            {!add.isPending && <Send className="size-3.5" />}
          </Button>
        </div>
      </form>
    </section>
  );
}

export default function TaskPanel({ taskId, board, people, onClose }) {
  const { data: task, isPending, isError } = useTask(taskId);
  const [confirming, setConfirming] = useState(false);

  const update = useBoardMutation(board.id, (data) => api(`/tasks/${taskId}`, { method: 'PATCH', body: data }), {
    onError: (err) => toast.error(err.message),
  });
  const move = useBoardMutation(board.id, (columnId) => api(`/tasks/${taskId}/move`, { method: 'PUT', body: { columnId, index: 10_000 } }), {
    onError: (err) => toast.error(err.message),
  });
  const remove = useBoardMutation(board.id, () => api(`/tasks/${taskId}`, { method: 'DELETE' }), {
    onSuccess: () => {
      toast.success('Task deleted');
      onClose();
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <Dialog open={Boolean(taskId)} onClose={onClose} side title={task?.title ?? 'Task'}>
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">
        <span className="text-xs text-muted">{task ? `Created by ${task.createdBy?.name ?? 'a former member'} · ${timeAgo(task.createdAt)}` : ''}</span>
        <div className="flex items-center gap-1">
          {confirming ? (
            <>
              <span className="mr-1 text-xs text-muted">Delete this task?</span>
              <Button size="sm" variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
                Delete
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                Keep
              </Button>
            </>
          ) : (
            <Button size="icon" variant="ghost" onClick={() => setConfirming(true)} aria-label="Delete task" title="Delete task" disabled={!task}>
              <Trash2 className="size-4" />
            </Button>
          )}
          <Button size="icon" variant="ghost" onClick={onClose} aria-label="Close">
            <X className="size-4" />
          </Button>
        </div>
      </div>

      <div className="scroll-thin flex-1 overflow-y-auto px-7 py-6">
        {isPending ? (
          <div className="grid h-40 place-items-center text-faint">
            <Spinner className="size-5" />
          </div>
        ) : isError ? (
          <p className="text-sm text-muted">This task was deleted or you no longer have access to it.</p>
        ) : (
          <>
            <EditableText
              value={task.title}
              maxLength={200}
              onSave={(title) => update.mutate({ title })}
              className="py-1 text-xl font-semibold tracking-tight"
            />

            <div className="mt-6 space-y-3">
              <Row icon={Columns3} label="Status">
                <select className={selectClass} style={chevron} value={task.column.id} onChange={(e) => move.mutate(e.target.value)} aria-label="Status">
                  {board.columns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </Row>
              <Row icon={User} label="Assignee">
                <select
                  className={selectClass}
                  style={chevron}
                  value={task.assignee?.id ?? ''}
                  onChange={(e) => update.mutate({ assigneeId: e.target.value || null })}
                  aria-label="Assignee"
                >
                  <option value="">Unassigned</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Row>
              <Row icon={Flag} label="Priority">
                <select className={selectClass} style={chevron} value={task.priority} onChange={(e) => update.mutate({ priority: e.target.value })} aria-label="Priority">
                  {PRIORITY_ORDER.map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY[p].label}
                    </option>
                  ))}
                </select>
              </Row>
              <Row icon={CalendarDays} label="Due date">
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    className={clsx(inputClass, 'h-9')}
                    value={dateInputValue(task.dueDate)}
                    onChange={(e) => update.mutate({ dueDate: e.target.value || null })}
                    aria-label="Due date"
                  />
                  {task.dueDate && (
                    <Button size="sm" variant="ghost" onClick={() => update.mutate({ dueDate: null })}>
                      Clear
                    </Button>
                  )}
                </div>
              </Row>
            </div>

            <h3 className="mt-8 mb-1.5 text-[13px] font-semibold">Description</h3>
            <EditableText
              multiline
              value={task.description}
              maxLength={5000}
              placeholder="Add more detail…"
              onSave={(description) => update.mutate({ description })}
            />

            <Comments task={task} projectId={board.id} />
          </>
        )}
      </div>
    </Dialog>
  );
}
