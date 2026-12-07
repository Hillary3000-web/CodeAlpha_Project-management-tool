import clsx from 'clsx';
import { avatarColour, initials } from '../../lib/format';

const SIZES = { xs: 'size-5 text-[9px]', sm: 'size-6 text-[10px]', md: 'size-8 text-xs', lg: 'size-10 text-sm' };

export default function Avatar({ user, size = 'md', online, className, title }) {
  return (
    <span className={clsx('relative inline-flex shrink-0', className)} title={title ?? user?.name}>
      <span
        className={clsx('inline-grid place-items-center rounded-full font-semibold text-white ring-2 ring-surface', SIZES[size])}
        style={{ background: avatarColour(user?.name) }}
        aria-hidden="true"
      >
        {initials(user?.name)}
      </span>
      {online && (
        <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-success ring-2 ring-surface" aria-label="online" />
      )}
    </span>
  );
}

/** Overlapping avatars, e.g. everyone on a board. */
export function AvatarStack({ users, max = 4, size = 'sm', onlineIds = [] }) {
  const shown = users.slice(0, max);
  const extra = users.length - shown.length;
  return (
    <div className="flex items-center -space-x-1.5">
      {shown.map((user) => (
        <Avatar key={user.id} user={user} size={size} online={onlineIds.includes(user.id)} />
      ))}
      {extra > 0 && (
        <span className={clsx('inline-grid place-items-center rounded-full bg-sunken font-semibold text-muted ring-2 ring-surface', SIZES[size])}>
          +{extra}
        </span>
      )}
    </div>
  );
}
