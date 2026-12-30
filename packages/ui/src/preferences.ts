import { THEMES, type Direction } from './tokens';

export const PREFERENCES_KEY = 'niche-preferences';
export const DEFAULT_DIRECTION: Direction = 'meadow';

/**
 * Runs before first paint so the page never flashes the wrong theme. The app fixes the direction;
 * the theme comes from storage, then the OS color scheme. Stores only UI preferences, never tokens or personal data.
 */
export const createPreferencesScript = (direction: Direction = DEFAULT_DIRECTION) =>
  `(function(){var d=document.documentElement;d.dataset.direction='${direction}';try{var p=JSON.parse(localStorage.getItem('${PREFERENCES_KEY}')||'{}');var themes=${JSON.stringify(THEMES)};d.dataset.theme=themes.indexOf(p.theme)>-1?p.theme:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');}catch(e){d.dataset.theme='light';}})();`;

export const preferencesScript = createPreferencesScript();
