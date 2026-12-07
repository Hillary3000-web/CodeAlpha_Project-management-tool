import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { FolderKanban, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { greeting, timeAgo } from '../lib/format';
import { keys, useProjects } from '../hooks/queries';
import AppHeader from '../components/AppHeader';
import Button from '../components/ui/Button';
import Dialog from '../components/ui/Dialog';
import Field from '../components/ui/Field';
import { AvatarStack } from '../components/ui/Avatar';

function NewProjectDialog({ open, onClose }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const create = useMutation({
    mutationFn: () => api('/projects', { method: 'POST', body: { title, description } }),
    onSuccess: (project) => {
      qc.invalidateQueries({ queryKey: keys.projects });
      onClose();
      setTitle('');
      setDescription('');
      navigate(`/projects/${project.id}`);
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <Dialog open={open} onClose={onClose} title="New project" description="Starts with To Do, In Progress and Done columns.">
      <form
        className="space-y-4 px-6 pt-5 pb-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (title.trim()) create.mutate();
        }}
      >
        <Field label="Name" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="e.g. Website relaunch" required />
        <Field label="Description" multiline value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} placeholder="What is this project about? (optional)" />
        <div className="flex justify-end gap-2 pt-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={create.isPending} disabled={!title.trim()}>
            Create project
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function ProjectCard({ project }) {
  const percent = project.taskCount ? Math.round((project.doneCount / project.taskCount) * 100) : 0;
  return (
    <Link
      to={`/projects/${project.id}`}
      className="group flex flex-col rounded-xl border border-line bg-surface p-5 shadow-card transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-pop"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="line-clamp-1 font-semibold group-hover:text-brand">{project.title}</h3>
        {project.role === 'member' && (
          <span className="shrink-0 rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium text-muted">Shared with you</span>
        )}
      </div>
      <p className="mt-1.5 line-clamp-2 min-h-10 text-sm text-muted">{project.description || 'No description'}</p>

      <div className="mt-5">
        <div className="flex justify-between text-xs text-muted">
          <span>
            {project.doneCount} of {project.taskCount} done
          </span>
          <span>{percent}%</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sunken">
          <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${percent}%` }} />
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <AvatarStack users={project.people} />
        <span className="text-xs text-faint">Updated {timeAgo(project.updatedAt)}</span>
      </div>
    </Link>
  );
}

function SkeletonCard() {
  return (
    <div className="h-[198px] animate-pulse rounded-xl border border-line bg-surface p-5">
      <div className="h-4 w-1/2 rounded bg-sunken" />
      <div className="mt-3 h-3 w-4/5 rounded bg-sunken" />
      <div className="mt-10 h-1.5 rounded bg-sunken" />
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { data: projects, isPending, isError, refetch } = useProjects();
  const [creating, setCreating] = useState(false);

  return (
    <div className="min-h-dvh">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {greeting()}, {user.name.split(' ')[0]}
            </h1>
            <p className="mt-1 text-sm text-muted">Here are the boards you’re working on.</p>
          </div>
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus className="size-4" /> New project
          </Button>
        </div>

        <div className="mt-8">
          {isPending ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : isError ? (
            <div className="rounded-xl border border-line bg-surface p-10 text-center">
              <p className="text-sm text-muted">Couldn’t load your projects.</p>
              <Button className="mt-4" onClick={() => refetch()}>Try again</Button>
            </div>
          ) : projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-16 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-xl bg-brand-soft text-brand">
                <FolderKanban className="size-6" />
              </span>
              <h2 className="mt-4 font-semibold">No projects yet</h2>
              <p className="mx-auto mt-1 max-w-xs text-sm text-muted">Create a board for your team, then invite people to work on it with you.</p>
              <Button variant="primary" className="mt-6" onClick={() => setCreating(true)}>
                <Plus className="size-4" /> Create your first project
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </div>
          )}
        </div>
      </main>
      <NewProjectDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
