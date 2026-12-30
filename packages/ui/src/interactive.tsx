'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './icons';

type RevealState = 'visible' | 'hidden' | 'shown';

/** Fades and lifts its children in when scrolled into view. Content below the fold is hidden only after hydration, so server HTML never flashes; reduced motion shows it at once. */
export function Reveal({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<RevealState>('visible');

  useEffect(() => {
    const node = ref.current as HTMLDivElement;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || node.getBoundingClientRect().top < innerHeight) return;
    setState('hidden');
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setState('shown');
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="ui-reveal" data-state={state} style={{ ['--reveal-delay' as string]: `${delay}ms` }}>
      {children}
    </div>
  );
}

/** Modal drawer. Closed drawers are `visibility: hidden`, so they leave the tab order without timers. Escape closes; focus moves in and returns. */
export function Drawer({
  open,
  onClose,
  title,
  closeLabel,
  side = 'end',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  side?: 'end' | 'bottom';
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus?.();
    };
  }, [open, onClose]);

  return (
    <div className="ui-drawer" data-open={open} data-side={side}>
      <div className="ui-drawer__scrim" onClick={onClose} aria-hidden="true" />
      <div ref={panel} className="ui-drawer__panel" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className="ui-drawer__head">
          <h2 style={{ fontSize: 'var(--font-size-xl)' }}>{title}</h2>
          <button type="button" className="ui-button" data-variant="ghost" data-size="icon" aria-label={closeLabel} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="ui-drawer__body">{children}</div>
      </div>
    </div>
  );
}
