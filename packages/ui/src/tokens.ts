/** `meadow` is the customer store, `console` the admin panel. Each app fixes its own direction. */
export const DIRECTIONS = ['meadow', 'console'] as const;
export type Direction = (typeof DIRECTIONS)[number];
export const THEMES = ['light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export const isTheme = (value: unknown): value is Theme => value === 'light' || value === 'dark';
export const isDirection = (value: unknown): value is Direction =>
  typeof value === 'string' && (DIRECTIONS as readonly string[]).includes(value);
