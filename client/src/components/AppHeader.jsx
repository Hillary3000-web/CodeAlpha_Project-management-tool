import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '../lib/auth-context';
import Avatar from './ui/Avatar';
import { LogoMark } from './ui/Logo';
import ThemeToggle from './ThemeToggle';

/** Top bar shared by every signed-in page. `children` fills the middle (e.g. a breadcrumb). */
export default function AppHeader({ children }) {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const menu = useRef(null);

  useEffect(() => {
    if (!open) return;
    const close = (event) => !menu.current?.contains(event.target) && setOpen(false);
    const onKey = (event) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-md">
      <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight" aria-label="ProjectSync home">
          <LogoMark className="size-7" />
          <span className="hidden sm:inline">ProjectSync</span>
        </Link>
        <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
        <ThemeToggle />
        <div className="relative" ref={menu}>
          <button
            onClick={() => setOpen((o) => !o)}
            className="flex items-center rounded-full p-0.5 hover:ring-4 hover:ring-sunken"
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label="Account menu"
          >
            <Avatar user={user} size="md" />
          </button>
          {open && (
            <div role="menu" className="absolute right-0 mt-2 w-64 animate-in rounded-xl border border-line bg-raised p-1.5 shadow-pop">
              <div className="px-3 py-2.5">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <p className="truncate text-xs text-muted">{user.isDemo ? 'Demo account' : user.email}</p>
              </div>
              <div className="my-1 h-px bg-line" />
              <button
                role="menuitem"
                onClick={signOut}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-muted hover:bg-sunken hover:text-ink"
              >
                <LogOut className="size-4" /> Sign out
              </button>
            </div>
          )}
        </div>
      </div>
      {user.isDemo && (
        <div className="border-t border-line bg-brand-soft px-4 py-1.5 text-center text-xs text-brand sm:px-6">
          You’re exploring a demo account. Changes are yours to play with.{' '}
          <button onClick={signOut} className="font-semibold underline-offset-2 hover:underline">
            Create a real account
          </button>
        </div>
      )}
    </header>
  );
}
