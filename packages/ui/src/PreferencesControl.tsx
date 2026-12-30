'use client';

import { useEffect, useState } from 'react';
import { translate, type Locale } from '@niche/core';
import { Icon } from './icons';
import { PREFERENCES_KEY } from './preferences';
import { THEMES, isTheme, type Theme } from './tokens';

/** Light and dark theme toggle. */
export function PreferencesControl({ locale }: { locale: Locale }) {
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    const { theme: current } = document.documentElement.dataset;
    if (isTheme(current)) setTheme(current);
  }, []);

  const nextTheme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length] as Theme;

  return (
    <div className="prefs">
      <button
        type="button"
        className="prefs__theme"
        aria-label={`${translate(locale, 'common.theme')}: ${translate(locale, nextTheme === 'dark' ? 'common.dark' : 'common.light')}`}
        onClick={() => {
          setTheme(nextTheme);
          document.documentElement.dataset.theme = nextTheme;
          localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ theme: nextTheme }));
        }}
      >
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
      </button>
    </div>
  );
}
