import { useState } from 'react';
import clsx from 'clsx';
import { Draggable, Droppable } from '@hello-pangea/dnd';
import { Plus } from 'lucide-react';
import TaskCard from './TaskCard';
import Button from '../ui/Button';
import { inputClass } from '../ui/Field';

const ACCENT = { 'To Do': 'bg-slate-400', 'In Progress': 'bg-amber-500', Done: 'bg-emerald-500' };

function AddTask({ onAdd }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] text-muted transition-colors hover:bg-sunken hover:text-ink"
      >
        <Plus className="size-4" /> Add task
      </button>
    );
  }

  const submit = (event) => {
    event.preventDefault();
    const value = title.trim();
    if (!value) return;
    onAdd(value);
    setTitle(''); // stay open for quick entry of several tasks
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <textarea
        autoFocus
        rows={2}
        value={title}
        maxLength={200}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) submit(e);
          if (e.key === 'Escape') setOpen(false);
        }}
        placeholder="What needs doing?"
        className={clsx(inputClass, 'resize-none py-2')}
      />
      <div className="flex gap-1.5">
        <Button type="submit" variant="primary" size="sm" disabled={!title.trim()}>
          Add
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export default function Column({ column, tasks, dragDisabled, onOpenTask, onAddTask }) {
  const done = column.title === 'Done';
  return (
    <section className="flex max-h-full w-[288px] shrink-0 flex-col rounded-xl bg-sunken/70 sm:w-[304px]" aria-label={column.title}>
      <header className="flex items-center gap-2 px-3 pt-3 pb-2">
        <span className={clsx('size-2 rounded-full', ACCENT[column.title] ?? 'bg-brand')} />
        <h2 className="text-[13px] font-semibold">{column.title}</h2>
        <span className="rounded-full bg-surface px-1.5 text-[11px] font-medium text-muted tabular-nums">{tasks.length}</span>
      </header>

      <Droppable droppableId={column.id} isDropDisabled={dragDisabled}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={clsx(
              'scroll-thin mx-1.5 flex min-h-16 flex-1 flex-col gap-2 overflow-y-auto rounded-lg px-1.5 pt-0.5 pb-2 transition-colors',
              snapshot.isDraggingOver && 'bg-brand/5',
            )}
          >
            {tasks.map((task, index) => (
              <Draggable key={task.id} draggableId={task.id} index={index} isDragDisabled={dragDisabled}>
                {(drag, dragSnapshot) => (
                  <TaskCard
                    task={task}
                    done={done}
                    onOpen={() => onOpenTask(task.id)}
                    dragging={dragSnapshot.isDragging}
                    innerRef={drag.innerRef}
                    draggableProps={drag.draggableProps}
                    dragHandleProps={drag.dragHandleProps}
                  />
                )}
              </Draggable>
            ))}
            {provided.placeholder}
            {tasks.length === 0 && !snapshot.isDraggingOver && (
              <p className="rounded-lg border border-dashed border-line-strong px-3 py-5 text-center text-xs text-faint">
                {dragDisabled ? 'No matching tasks' : 'Drop tasks here'}
              </p>
            )}
          </div>
        )}
      </Droppable>

      <div className="px-3 pt-1 pb-3">
        <AddTask onAdd={(title) => onAddTask(column.id, title)} />
      </div>
    </section>
  );
}
