import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../lib/theme';
import Button from './ui/Button';

export default function ThemeToggle() {
  const [dark, toggle] = useTheme();
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} title="Toggle theme">
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}
