const DAY = 24 * 60 * 60 * 1000;

export const initials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || '?';

// A stable colour per person (from their name), so a teammate always looks the same.
const AVATAR_COLOURS = ['#6366f1', '#0284c7', '#0d9488', '#16a34a', '#d97706', '#dc2626', '#db2777', '#7c3aed'];
export const avatarColour = (name = '') => {
  let hash = 2166136261; // FNV-1a
  for (const char of name) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  hash ^= hash >>> 15; // mix the high bits in, so similar names spread out
  return AVATAR_COLOURS[(hash >>> 0) % AVATAR_COLOURS.length];
};

export const PRIORITY = {
  LOW: { label: 'Low', dot: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-300', chip: 'bg-slate-100 dark:bg-slate-500/15' },
  MEDIUM: { label: 'Medium', dot: 'bg-sky-500', text: 'text-sky-700 dark:text-sky-300', chip: 'bg-sky-50 dark:bg-sky-500/15' },
  HIGH: { label: 'High', dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300', chip: 'bg-amber-50 dark:bg-amber-500/15' },
  URGENT: { label: 'Urgent', dot: 'bg-red-500', text: 'text-red-700 dark:text-red-300', chip: 'bg-red-50 dark:bg-red-500/15' },
};
export const PRIORITY_ORDER = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

/** Due dates are calendar days (stored as UTC midnight). */
const dueDay = (iso) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};
const today = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

export function dueInfo(iso, { done = false } = {}) {
  if (!iso) return null;
  const days = Math.round((dueDay(iso) - today()) / DAY);
  const label =
    days === 0 ? 'Today'
    : days === 1 ? 'Tomorrow'
    : days === -1 ? 'Yesterday'
    : dueDay(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const tone = done ? 'done' : days < 0 ? 'overdue' : days <= 1 ? 'soon' : 'later';
  return { label, tone, days };
}

/** "2026-12-31" for <input type="date">. */
export const dateInputValue = (iso) => (iso ? iso.slice(0, 10) : '');

export function timeAgo(iso) {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
};
