'use client';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@niche/ui';
import { NAVIGATION } from '../domain/navigation';
import { useLocale } from './context';
import { useRouter } from './navigation';

/** Jump-to palette (Ctrl/Cmd+K): filters the sections, arrows move, Enter opens, Escape closes and returns focus. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, href } = useLocale();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const needle = query.trim().toLowerCase();
  const items = NAVIGATION.filter((item) => t(item.label).toLowerCase().includes(needle));

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    setQuery('');
    setActive(0);
    input.current?.focus();
    return () => previous?.focus?.();
  }, [open]);

  if (!open) return null;
  const go = (index: number) => {
    const item = items[index];
    if (!item) return;
    onClose();
    router.push(href(item.path));
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') onClose();
    else if (event.key === 'ArrowDown') setActive(Math.min(active + 1, items.length - 1));
    else if (event.key === 'ArrowUp') setActive(Math.max(active - 1, 0));
    else if (event.key === 'Enter') go(active);
    else if (event.key !== 'Tab') return;
    event.preventDefault();
  };
  return (
    <div className="palette-backdrop" onMouseDown={onClose}>
      <div className="palette" role="dialog" aria-modal="true" aria-label={t('admin.common.commandTitle')} onMouseDown={(event) => event.stopPropagation()}>
        <div className="palette__field">
          <Icon name="search" size={18} />
          <input
            ref={input}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={items[active] ? `palette-${items[active].id}` : undefined}
            aria-label={t('admin.common.commandOpen')}
            placeholder={t('admin.common.commandOpen')}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKey}
          />
        </div>
        <ul id="palette-list" role="listbox" aria-label={t('admin.common.commandTitle')}>
          {items.map((item, index) => (
            <li key={item.id} id={`palette-${item.id}`} role="option" aria-selected={index === active} onMouseEnter={() => setActive(index)} onClick={() => go(index)}>
              <Icon name={item.icon} size={18} />
              {t(item.label)}
            </li>
          ))}
        </ul>
        {items.length === 0 ? <p className="palette__none">{t('admin.common.commandNone')}</p> : null}
        <p className="palette__hint">{t('admin.common.commandHint')}</p>
      </div>
    </div>
  );
}
