'use client';

import { useEffect, useState } from 'react';
import { translate, type Locale } from '@niche/core';
import { THEMES, isDirection, isTheme, type Direction, type Theme } from './tokens';
import { PREFERENCES_KEY } from './preferences';

function apply(direction: Direction, theme: Theme) {
  document.documentElement.dataset.direction = direction;
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ direction, theme }));
}

/** Light and dark theme toggle. */
export function PreferencesControl({ locale }: { locale: Locale }) {
  const [direction, setDirection] = useState<Direction>('hearth');
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    const { direction: d, theme: t } = document.documentElement.dataset;
    if (isDirection(d)) setDirection(d);
    if (isTheme(t)) setTheme(t);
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
          apply(direction, nextTheme);
        }}
      >
        {theme === 'dark' ? '☀' : '☾'}
      </button>
    </div>
  );
}
