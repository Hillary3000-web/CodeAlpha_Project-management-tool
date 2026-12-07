import clsx from 'clsx';
import { CalendarDays, MessageSquare } from 'lucide-react';
import { dueInfo, PRIORITY } from '../../lib/format';
import Avatar from '../ui/Avatar';

const DUE_TONE = {
  overdue: 'text-danger bg-danger-soft',
  soon: 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-500/15',
  later: 'text-muted bg-sunken',
  done: 'text-faint bg-sunken line-through',
};

export function PriorityBadge({ priority, className }) {
  const p = PRIORITY[priority] ?? PRIORITY.MEDIUM;
  return (
    <span className={clsx('inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium', p.chip, p.text, className)}>
      <span className={clsx('size-1.5 rounded-full', p.dot)} />
      {p.label}
    </span>
  );
}

export function DueBadge({ dueDate, done }) {
  const due = dueInfo(dueDate, { done });
  if (!due) return null;
  return (
    <span
      className={clsx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium', DUE_TONE[due.tone])}
      title={due.tone === 'overdue' ? 'Overdue' : 'Due date'}
    >
      <CalendarDays className="size-3" />
      {due.label}
    </span>
  );
}

/** A card on the board. Drag props come from the drag-and-drop library. */
export default function TaskCard({ task, done, onOpen, dragging, innerRef, draggableProps, dragHandleProps }) {
  return (
    <article
      ref={innerRef}
      {...draggableProps}
      {...dragHandleProps}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter') onOpen();
        dragHandleProps?.onKeyDown?.(event);
      }}
      aria-label={`${task.title}. Press Enter to open, Space to pick up and move.`}
      className={clsx(
        'group cursor-pointer rounded-lg border bg-raised p-3 text-left outline-none transition-[box-shadow,border-color]',
        'focus-visible:ring-2 focus-visible:ring-brand',
        dragging ? 'rotate-[1.5deg] border-brand/50 shadow-pop' : 'border-line shadow-card hover:border-line-strong',
      )}
      style={draggableProps?.style}
    >
      <p className={clsx('text-[13.5px] leading-snug font-medium break-words', done && 'text-muted')}>{task.title}</p>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <PriorityBadge priority={task.priority} />
        <DueBadge dueDate={task.dueDate} done={done} />
        {task._count?.comments > 0 && (
          <span className="inline-flex items-center gap-1 text-[11px] text-faint" title={`${task._count.comments} comments`}>
            <MessageSquare className="size-3" />
            {task._count.comments}
          </span>
        )}
        {task.assignee && <Avatar user={task.assignee} size="xs" className="ml-auto" title={`Assigned to ${task.assignee.name}`} />}
      </div>
    </article>
  );
}
