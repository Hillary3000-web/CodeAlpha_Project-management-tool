import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Activity, Radio, Users } from 'lucide-react';
import { useAuth } from '../lib/auth-context';
import Button from '../components/ui/Button';
import Field from '../components/ui/Field';
import Logo from '../components/ui/Logo';
import ThemeToggle from '../components/ThemeToggle';

const FEATURES = [
  { icon: Radio, title: 'Live for everyone', text: 'Cards move on every teammate’s screen the moment they change.' },
  { icon: Users, title: 'Built for small teams', text: 'Invite people, assign tasks and see who’s on the board right now.' },
  { icon: Activity, title: 'Nothing gets lost', text: 'Priorities, due dates, comments and a full activity history.' },
];

export default function AuthPage({ mode }) {
  const signingUp = mode === 'signup';
  const { signIn, signUp, startDemo } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');

  const done = () => navigate(location.state?.from ?? '/', { replace: true });
  const update = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy('form');
    try {
      if (signingUp) await signUp(form.name, form.email, form.password);
      else await signIn(form.email, form.password);
      done();
    } catch (err) {
      setError(err.message);
      setBusy(null);
    }
  }

  async function demo() {
    setBusy('demo');
    try {
      await startDemo();
      toast.success('Welcome! This is a sample board you can change freely.');
      done();
    } catch (err) {
      toast.error(err.message);
      setBusy(null);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden bg-[#111027] p-12 text-white lg:flex lg:flex-col">
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              'radial-gradient(60% 50% at 20% 10%, rgba(99,102,241,.45), transparent 70%), radial-gradient(50% 40% at 90% 90%, rgba(14,165,233,.25), transparent 70%)',
          }}
        />
        <Logo className="relative text-lg text-white" />
        <div className="relative mt-auto max-w-md">
          <h2 className="text-4xl leading-tight font-semibold tracking-tight">Your team’s work, in sync.</h2>
          <p className="mt-4 text-[15px] leading-relaxed text-white/70">
            Shared Kanban boards that update in real time, so everyone always sees the same plan.
          </p>
          <ul className="mt-10 space-y-6">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <Icon className="size-5" />
                </span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="mt-0.5 text-sm text-white/60">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-16 text-xs text-white/40">React · Express · PostgreSQL · Socket.IO</p>
      </aside>

      {/* Form */}
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <Logo className="lg:invisible" />
          <ThemeToggle />
        </div>

        <div className="mx-auto my-auto w-full max-w-sm py-12">
          <h1 className="text-2xl font-semibold tracking-tight">{signingUp ? 'Create your account' : 'Welcome back'}</h1>
          <p className="mt-2 text-sm text-muted">
            {signingUp ? 'Free, and ready in seconds.' : 'Sign in to pick up where your team left off.'}
          </p>

          <Button variant="secondary" size="lg" className="mt-8 w-full justify-center" onClick={demo} loading={busy === 'demo'} disabled={Boolean(busy)}>
            Try the demo, no sign-up
          </Button>

          <div className="my-6 flex items-center gap-3 text-xs text-faint">
            <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
          </div>

          <form onSubmit={submit} className="space-y-4" noValidate>
            {signingUp && (
              <Field label="Name" autoComplete="name" value={form.name} onChange={update('name')} required maxLength={80} placeholder="Ada Lovelace" />
            )}
            <Field label="Email" type="email" autoComplete="email" value={form.email} onChange={update('email')} required placeholder="you@company.com" />
            <Field
              label="Password"
              type="password"
              autoComplete={signingUp ? 'new-password' : 'current-password'}
              value={form.password}
              onChange={update('password')}
              required
              minLength={signingUp ? 8 : undefined}
              hint={signingUp ? 'At least 8 characters.' : undefined}
            />
            {error && (
              <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger">
                {error}
              </p>
            )}
            <Button type="submit" variant="primary" size="lg" className="w-full justify-center" loading={busy === 'form'} disabled={Boolean(busy)}>
              {signingUp ? 'Create account' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted">
            {signingUp ? 'Already have an account? ' : 'New to ProjectSync? '}
            <Link to={signingUp ? '/login' : '/signup'} state={location.state} className="font-medium text-brand hover:underline">
              {signingUp ? 'Sign in' : 'Create an account'}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
