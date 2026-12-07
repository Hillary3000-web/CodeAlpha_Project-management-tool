import { X } from 'lucide-react';
import { timeAgo } from '../../lib/format';
import { useActivity } from '../../hooks/queries';
import Avatar from '../ui/Avatar';
import Button from '../ui/Button';
import Spinner from '../ui/Spinner';

/** The board's history, newest first. Shown beside the board on wide screens. */
export default function ActivityPanel({ projectId, onClose }) {
  const { data: activity, isPending } = useActivity(projectId, true);

  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-80 max-w-[85vw] animate-slide flex-col border-l border-line bg-surface shadow-pop lg:static lg:z-auto lg:shrink-0 lg:shadow-none" aria-label="Activity">
      <div className="flex h-12 items-center justify-between px-4">
        <h2 className="text-sm font-semibold">Activity</h2>
        <Button size="icon" variant="ghost" onClick={onClose} aria-label="Close activity">
          <X className="size-4" />
        </Button>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto px-4 pb-6">
        {isPending ? (
          <div className="grid h-24 place-items-center text-faint">
            <Spinner className="size-5" />
          </div>
        ) : activity.length === 0 ? (
          <p className="text-sm text-muted">Nothing yet.</p>
        ) : (
          <ol className="relative space-y-4 before:absolute before:top-2 before:bottom-2 before:left-[11px] before:w-px before:bg-line">
            {activity.map((item) => (
              <li key={item.id} className="relative flex gap-3">
                <Avatar user={item.actor ?? { name: '?' }} size="sm" />
                <p className="min-w-0 pt-0.5 text-[13px] leading-snug break-words">
                  <span className="font-medium">{item.actor?.name ?? 'A former member'}</span>{' '}
                  <span className="text-muted">{item.message}</span>
                  <span className="mt-0.5 block text-[11px] text-faint">{timeAgo(item.createdAt)}</span>
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </aside>
  );
}
