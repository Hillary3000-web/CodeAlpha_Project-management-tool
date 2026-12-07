import { useCallback, useSyncExternalStore } from 'react';

const KEY = 'projectsync:theme';
const listeners = new Set();

const isDark = () => document.documentElement.classList.contains('dark');

function setDark(dark) {
  document.documentElement.classList.toggle('dark', dark);
  localStorage.setItem(KEY, dark ? 'dark' : 'light');
  listeners.forEach((listener) => listener());
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** [dark, toggle]. The initial value is set by a script in index.html before first paint. */
export function useTheme() {
  const dark = useSyncExternalStore(subscribe, isDark);
  const toggle = useCallback(() => setDark(!isDark()), []);
  return [dark, toggle];
}
