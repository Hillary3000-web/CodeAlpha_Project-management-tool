import { Link } from 'react-router-dom';
import { LogoMark } from '../components/ui/Logo';

export default function NotFoundPage({ title = 'Page not found', message = 'The page you’re looking for doesn’t exist or was moved.' }) {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="max-w-sm text-center">
        <LogoMark className="mx-auto size-10" />
        <h1 className="mt-6 text-xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted">{message}</p>
        <Link to="/" className="mt-6 inline-flex h-9 items-center rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-strong">
          Back to your projects
        </Link>
      </div>
    </main>
  );
}
