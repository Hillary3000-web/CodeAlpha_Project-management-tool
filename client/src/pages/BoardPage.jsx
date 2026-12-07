import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { DragDropContext } from '@hello-pangea/dnd';
import { toast } from 'sonner';
import clsx from 'clsx';
import { ChevronRight, History, Search, Settings2, UserPlus, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { PRIORITY, PRIORITY_ORDER } from '../lib/format';
import { keys, useBoard, useBoardMutation, useLiveBoard } from '../hooks/queries';
import AppHeader from '../components/AppHeader';
import Column from '../components/board/Column';
import TaskPanel from '../components/board/TaskPanel';
import ShareDialog from '../components/board/ShareDialog';
import ActivityPanel from '../components/board/ActivityPanel';
import ProjectSettings from '../components/board/ProjectSettings';
import Button from '../components/ui/Button';
import { AvatarStack } from '../components/ui/Avatar';
import { FullPageSpinner } from '../components/ui/Spinner';
import NotFoundPage from './NotFoundPage';

/** Moves a card inside the cached board, so a drag feels instant before the server answers. */
function moveInBoard(board, taskId, toColumnId, index) {
  let moving;
  const columns = board.columns.map((column) => {
    const found = column.tasks.find((t) => t.id === taskId);
    if (!found) return column;
    moving = found;
    return { ...column, tasks: column.tasks.filter((t) => t.id !== taskId) };
  });
  if (!moving) return board;
  return {
    ...board,
    columns: columns.map((column) => {
      if (column.id !== toColumnId) return column;
      const tasks = [...column.tasks];
      tasks.splice(index, 0, { ...moving, columnId: toColumnId });
      return { ...column, tasks };
    }),
  };
}

const chipClass = (active) =>
  clsx(
    'h-8 rounded-md border px-2.5 text-[13px] font-medium transition-colors',
    active ? 'border-brand/40 bg-brand-soft text-brand' : 'border-line bg-surface text-muted hover:text-ink hover:border-line-strong',
  );

export default function BoardPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const { data: board, isPending, error } = useBoard(projectId);

  const [query, setQuery] = useState('');
  const [assignee, setAssignee] = useState('all'); // all | me | none
  const [priority, setPriority] = useState('all');
  const [showActivity, setShowActivity] = useState(() => window.innerWidth >= 1280);
  const [sharing, setSharing] = useState(false);
  const [settings, setSettings] = useState(false);

  const online = useLiveBoard(projectId, {
    onRevoked: () => {
      toast.info('You no longer have access to that board.');
      qc.removeQueries({ queryKey: keys.board(projectId) });
      qc.invalidateQueries({ queryKey: keys.projects });
      navigate('/', { replace: true });
    },
  });

  const openTaskId = params.get('task');
  const openTask = (id) => setParams(id ? { task: id } : {}, { replace: !id });

  const addTask = useBoardMutation(projectId, ({ columnId, title }) => api('/tasks', { method: 'POST', body: { columnId, title } }), {
    onError: (err) => toast.error(err.message),
  });
  const moveTask = useBoardMutation(
    projectId,
    ({ taskId, columnId, index }) => api(`/tasks/${taskId}/move`, { method: 'PUT', body: { columnId, index } }),
    { onError: (err) => toast.error(err.message) },
  );

  const people = useMemo(() => (board ? [board.owner, ...board.members] : []), [board]);
  const filtering = query.trim() !== '' || assignee !== 'all' || priority !== 'all';

  const visible = (task) => {
    const q = query.trim().toLowerCase();
    if (q && !`${task.title} ${task.description ?? ''}`.toLowerCase().includes(q)) return false;
    if (assignee === 'me' && task.assigneeId !== user.id) return false;
    if (assignee === 'none' && task.assigneeId) return false;
    if (priority !== 'all' && task.priority !== priority) return false;
    return true;
  };

  function onDragEnd({ draggableId, source, destination }) {
    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;
    const move = { taskId: draggableId, columnId: destination.droppableId, index: destination.index };
    qc.cancelQueries({ queryKey: keys.board(projectId) });
    qc.setQueryData(keys.board(projectId), (old) => old && moveInBoard(old, move.taskId, move.columnId, move.index));
    moveTask.mutate(move);
  }

  if (isPending) return <FullPageSpinner />;
  if (error) {
    return error.status === 404 ? (
      <NotFoundPage title="Board not found" message="It may have been deleted, or you were removed from it." />
    ) : (
      <NotFoundPage title="Couldn’t load this board" message={error.message} />
    );
  }

  const taskCount = board.columns.reduce((n, c) => n + c.tasks.length, 0);

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader>
        <nav className="flex min-w-0 items-center gap-1 text-sm" aria-label="Breadcrumb">
          <ChevronRight className="size-4 shrink-0 text-faint" />
          <Link to="/" className="hidden text-muted hover:text-ink sm:inline">
            Projects
          </Link>
          <ChevronRight className="hidden size-4 shrink-0 text-faint sm:inline" />
          <span className="truncate font-medium">{board.title}</span>
        </nav>
      </AppHeader>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-4 py-2.5 sm:px-6">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter tasks"
            aria-label="Filter tasks"
            className="h-8 w-36 rounded-md border border-line bg-surface pr-2 pl-8 text-[13px] placeholder:text-faint focus:border-brand focus:outline-none sm:w-56"
          />
        </div>
        <button className={chipClass(assignee === 'me')} onClick={() => setAssignee(assignee === 'me' ? 'all' : 'me')} aria-pressed={assignee === 'me'}>
          My tasks
        </button>
        <button className={clsx(chipClass(assignee === 'none'), 'hidden sm:block')} onClick={() => setAssignee(assignee === 'none' ? 'all' : 'none')} aria-pressed={assignee === 'none'}>
          Unassigned
        </button>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          aria-label="Filter by priority"
          className={clsx(chipClass(priority !== 'all'), 'hidden cursor-pointer pr-1 sm:block')}
        >
          <option value="all">Any priority</option>
          {PRIORITY_ORDER.map((p) => (
            <option key={p} value={p}>
              {PRIORITY[p].label}
            </option>
          ))}
        </select>
        {filtering && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setQuery('');
              setAssignee('all');
              setPriority('all');
            }}
          >
            <X className="size-3.5" /> Clear
          </Button>
        )}

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <span className="hidden text-xs text-faint md:inline">{taskCount} tasks</span>
          <button onClick={() => setSharing(true)} className="hidden rounded-full p-0.5 sm:block hover:ring-4 hover:ring-sunken" aria-label="People on this board">
            <AvatarStack users={people} onlineIds={online} max={5} />
          </button>
          <Button size="sm" onClick={() => setSharing(true)}>
            <UserPlus className="size-4" /> <span className="hidden sm:inline">Share</span>
          </Button>
          <Button size="sm" variant={showActivity ? 'secondary' : 'ghost'} onClick={() => setShowActivity((s) => !s)} aria-pressed={showActivity}>
            <History className="size-4" /> <span className="hidden sm:inline">Activity</span>
          </Button>
          {board.role === 'owner' && (
            <Button size="icon" variant="ghost" onClick={() => setSettings(true)} aria-label="Project settings" title="Project settings">
              <Settings2 className="size-4" />
            </Button>
          )}
        </div>
      </div>

      {filtering && (
        <p className="border-b border-line bg-brand-soft px-6 py-1.5 text-xs text-brand">Filters are on, so dragging is paused. Clear them to move cards.</p>
      )}

      <div className="flex min-h-0 flex-1">
        <main className="scroll-thin flex min-w-0 flex-1 items-start gap-4 overflow-x-auto p-4 sm:p-6">
          <DragDropContext onDragEnd={onDragEnd}>
            {board.columns.map((column) => (
              <Column
                key={column.id}
                column={column}
                tasks={column.tasks.filter(visible)}
                dragDisabled={filtering}
                onOpenTask={openTask}
                onAddTask={(columnId, title) => addTask.mutate({ columnId, title })}
              />
            ))}
          </DragDropContext>
        </main>
        {showActivity && <ActivityPanel projectId={projectId} onClose={() => setShowActivity(false)} />}
      </div>

      <TaskPanel taskId={openTaskId} board={board} people={people} onClose={() => openTask(null)} />
      <ShareDialog open={sharing} onClose={() => setSharing(false)} board={board} onlineIds={online} />
      {settings && <ProjectSettings open onClose={() => setSettings(false)} board={board} />}
    </div>
  );
}
