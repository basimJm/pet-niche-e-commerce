import { DIRECTIONS, THEMES } from './tokens';

export const PREFERENCES_KEY = 'niche-preferences';
export const DEFAULT_DIRECTION = 'hearth';

/**
 * Runs before first paint so the page never flashes the wrong theme. Reads storage,
 * then the OS color scheme. Stores only UI preferences, never tokens or personal data.
 */
export const preferencesScript = `(function(){try{var d=document.documentElement;var p=JSON.parse(localStorage.getItem('${PREFERENCES_KEY}')||'{}');var dirs=${JSON.stringify(DIRECTIONS)};var themes=${JSON.stringify(THEMES)};var dir=dirs.indexOf(p.direction)>-1?p.direction:'${DEFAULT_DIRECTION}';var th=themes.indexOf(p.theme)>-1?p.theme:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');d.dataset.direction=dir;d.dataset.theme=th;}catch(e){document.documentElement.dataset.direction='${DEFAULT_DIRECTION}';document.documentElement.dataset.theme='light';}})();`;
