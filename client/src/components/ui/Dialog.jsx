import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { X } from 'lucide-react';

/**
 * A modal dialog (or a right-hand panel with side). Closes on Escape and on a click outside,
 * moves focus inside when it opens, and returns it afterwards.
 */
export default function Dialog({ open, onClose, title, description, children, side = false, className }) {
  const panel = useRef(null);
  // Callers pass a new onClose each render; keep the latest without re-running the effect.
  const closeRef = useRef(onClose);
  useLayoutEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const onKey = (event) => event.key === 'Escape' && closeRef.current();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    // Focus the first field, or the panel itself.
    requestAnimationFrame(() => {
      const target = panel.current?.querySelector('[autofocus], input, textarea, select') ?? panel.current;
      target?.focus();
    });
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className={clsx('fixed inset-0 z-50 flex bg-black/40 backdrop-blur-[2px]', side ? 'justify-end' : 'items-start justify-center p-4 pt-[12vh]')}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={clsx(
          'relative flex flex-col bg-surface shadow-pop outline-none',
          side
            ? 'h-full w-full max-w-xl animate-slide border-l border-line'
            : 'max-h-[80vh] w-full max-w-md animate-in rounded-2xl border border-line',
          className,
        )}
      >
        {title && !side && (
          <div className="flex items-start justify-between gap-4 px-6 pt-5">
            <div>
              <h2 className="text-base font-semibold">{title}</h2>
              {description && <p className="mt-1 text-sm text-muted">{description}</p>}
            </div>
            <button onClick={onClose} className="-mr-2 rounded-md p-1.5 text-faint hover:bg-sunken hover:text-ink" aria-label="Close">
              <X className="size-4" />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>,
    document.body,
  );
}
