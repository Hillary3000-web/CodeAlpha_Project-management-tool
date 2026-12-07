import { useId } from 'react';
import clsx from 'clsx';

export const inputClass =
  'w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-faint shadow-sm ' +
  'transition-colors hover:border-line-strong focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/15 ' +
  'disabled:opacity-60';

/** A labelled input or textarea. Extra props go to the control. */
export default function Field({ label, hint, error, multiline = false, className, ...props }) {
  const id = useId();
  const Control = multiline ? 'textarea' : 'input';
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink">
          {label}
        </label>
      )}
      <Control
        id={id}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={hint || error ? `${id}-hint` : undefined}
        className={clsx(inputClass, multiline ? 'min-h-24 resize-y py-2.5 leading-relaxed' : 'h-10')}
        {...props}
      />
      {(hint || error) && (
        <p id={`${id}-hint`} className={clsx('mt-1.5 text-xs', error ? 'text-danger' : 'text-faint')}>
          {error || hint}
        </p>
      )}
    </div>
  );
}
