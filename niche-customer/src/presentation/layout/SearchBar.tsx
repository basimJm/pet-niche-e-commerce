'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { Locale } from '@niche/core';
import { translate } from '@/i18n';
import type { RecentSearch, Suggestion } from '../../domain/types';
import { settings } from '../../infrastructure/settings';
import { CloseIcon, SearchIcon } from '../icons';
import { useAuth, useServices } from '../providers/AppProviders';

type Panel = { kind: 'suggestions'; items: Suggestion[] } | { kind: 'idle'; popular: string[]; recent: RecentSearch[] } | { kind: 'closed' };

/** Search box with suggestions while typing and popular/recent searches when empty. Enter always goes to the results page. */
export function SearchBar({ locale, initial = '' }: { locale: Locale; initial?: string }) {
  const router = useRouter();
  const services = useServices();
  const auth = useAuth();
  const [value, setValue] = useState(initial);
  const [panel, setPanel] = useState<Panel>({ kind: 'closed' });
  const [active, setActive] = useState(-1);
  const rootRef = useRef<HTMLFormElement>(null);
  const listId = useId();
  const term = value.trim();

  useEffect(() => {
    if (panel.kind === 'closed') return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        if (term.length >= settings.searchMinLength) {
          const items = await services.search.suggestions(term);
          if (live) setPanel({ kind: 'suggestions', items });
        } else {
          const [popular, recent] = await Promise.all([services.search.popular().catch(() => []), auth.status === 'authed' ? services.search.recent().catch(() => []) : Promise.resolve([])]);
          if (live) setPanel({ kind: 'idle', popular, recent });
        }
      } catch {
        if (live) setPanel({ kind: 'closed' });
      }
    }, settings.searchDebounceMs);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // The panel kind only matters for being open; re-running on every panel change would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, panel.kind === 'closed', services, auth.status]);

  useEffect(() => {
    const onPointer = (event: Event) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setPanel({ kind: 'closed' });
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, []);

  const go = (q: string) => {
    const query = q.trim();
    if (query.length < settings.searchMinLength) return;
    setPanel({ kind: 'closed' });
    setValue(query);
    if (auth.status === 'authed') void services.search.record(query).catch(() => undefined);
    router.push(`/${locale}/search?q=${encodeURIComponent(query)}`);
  };

  const options: { key: string; label: string; run: () => void }[] =
    panel.kind === 'suggestions'
      ? panel.items.map((s) => ({ key: s.id, label: s.name[locale], run: () => router.push(`/${locale}/products/${encodeURIComponent(s.slug)}`) }))
      : panel.kind === 'idle'
        ? [...panel.recent.map((r) => ({ key: `r-${r.id}`, label: r.query, run: () => go(r.query) })), ...panel.popular.map((p) => ({ key: `p-${p}`, label: p, run: () => go(p) }))]
        : [];

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (active >= 0 && options[active]) options[active].run();
    else go(value);
  };

  // Only reachable from the recent searches list, which exists only in the idle panel.
  const removeRecent = async (item: RecentSearch) => {
    const idle = panel as Extract<Panel, { kind: 'idle' }>;
    await services.search.removeRecent(item.id).catch(() => undefined);
    setPanel({ ...idle, recent: idle.recent.filter((r) => r.id !== item.id) });
  };

  const clearRecent = async () => {
    const idle = panel as Extract<Panel, { kind: 'idle' }>;
    await services.search.clearRecent().catch(() => undefined);
    setPanel({ ...idle, recent: [] });
  };

  return (
    <form ref={rootRef} className="search-bar" role="search" aria-label={translate(locale, 'search.label')} onSubmit={onSubmit}>
      <SearchIcon className="search-bar__icon" />
      <input
        type="search"
        name="q"
        role="combobox"
        aria-expanded={panel.kind !== 'closed' && options.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        maxLength={settings.searchMaxLength}
        placeholder={translate(locale, 'search.placeholder')}
        aria-label={translate(locale, 'search.label')}
        value={value}
        onFocus={() => panel.kind === 'closed' && setPanel({ kind: 'idle', popular: [], recent: [] })}
        onChange={(event) => {
          setValue(event.target.value);
          setActive(-1);
          if (panel.kind === 'closed') setPanel({ kind: 'idle', popular: [], recent: [] });
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setPanel({ kind: 'closed' });
          if (event.key === 'ArrowDown' && options.length > 0) {
            event.preventDefault();
            setActive((index) => (index + 1) % options.length);
          }
          if (event.key === 'ArrowUp' && options.length > 0) {
            event.preventDefault();
            setActive((index) => (index <= 0 ? options.length - 1 : index - 1));
          }
        }}
      />
      {value ? (
        <button type="button" className="search-bar__clear" aria-label={translate(locale, 'search.clear')} onClick={() => setValue('')}>
          <CloseIcon />
        </button>
      ) : null}
      <button type="submit" className="search-bar__submit">
        {translate(locale, 'search.submit')}
      </button>
      {panel.kind !== 'closed' && options.length > 0 ? (
        <div className="search-panel">
          {panel.kind === 'idle' && panel.recent.length > 0 ? (
            <div className="search-panel__head">
              <span>{translate(locale, 'search.recent')}</span>
              <button type="button" onClick={clearRecent}>
                {translate(locale, 'search.clearRecent')}
              </button>
            </div>
          ) : null}
          <ul id={listId} role="listbox" aria-label={translate(locale, panel.kind === 'suggestions' ? 'search.suggestions' : 'search.popular')}>
            {options.map((option, index) => {
              const recent = panel.kind === 'idle' && option.key.startsWith('r-') ? panel.recent[index] : undefined;
              return (
                <li key={option.key} id={`${listId}-${index}`} role="option" aria-selected={index === active}>
                  <button type="button" onClick={option.run}>
                    {option.label}
                  </button>
                  {recent ? (
                    <button type="button" className="search-panel__remove" aria-label={translate(locale, 'search.removeRecent', { term: recent.query })} onClick={() => removeRecent(recent)}>
                      <CloseIcon />
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </form>
  );
}
