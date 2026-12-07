import clsx from 'clsx';

export function LogoMark({ className }) {
  return (
    <svg viewBox="0 0 32 32" className={clsx('shrink-0', className)} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--brand)" />
      <g fill="#fff">
        <rect x="7" y="7" width="5" height="18" rx="1.6" />
        <rect x="13.5" y="7" width="5" height="12" rx="1.6" opacity=".85" />
        <rect x="20" y="7" width="5" height="8" rx="1.6" opacity=".7" />
      </g>
    </svg>
  );
}

export default function Logo({ className }) {
  return (
    <span className={clsx('inline-flex items-center gap-2 font-semibold tracking-tight', className)}>
      <LogoMark className="size-7" />
      ProjectSync
    </span>
  );
}
