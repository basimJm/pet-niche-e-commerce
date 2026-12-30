import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { PreferencesControl } from './PreferencesControl';
import { PREFERENCES_KEY, createPreferencesScript, preferencesScript } from './preferences';

describe('PreferencesControl', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.dataset.theme = 'dark';
  });

  it('reads the current theme, toggles it and stores it', () => {
    render(<PreferencesControl locale="en" />);
    fireEvent.click(screen.getByRole('button', { name: 'Theme: Light' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(JSON.parse(localStorage.getItem(PREFERENCES_KEY) as string)).toEqual({ theme: 'light' });
    expect(screen.getByRole('button', { name: 'Theme: Dark' })).toBeInTheDocument();
  });

  it('keeps the default when the page has no valid theme', () => {
    document.documentElement.dataset.theme = 'bogus';
    render(<PreferencesControl locale="ar" />);
    expect(screen.getByRole('button', { name: 'المظهر: داكن' })).toBeInTheDocument();
  });
});

describe('preferences script', () => {
  const run = (script = preferencesScript) => new Function(script)();

  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.direction;
    delete document.documentElement.dataset.theme;
    window.matchMedia = ((query: string) => ({ matches: query.includes('dark') })) as typeof window.matchMedia;
  });

  it('sets the app direction, then uses storage before the OS scheme', () => {
    run();
    expect(document.documentElement.dataset).toMatchObject({ direction: 'meadow', theme: 'dark' });
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ theme: 'light' }));
    run(createPreferencesScript('console'));
    expect(document.documentElement.dataset).toMatchObject({ direction: 'console', theme: 'light' });
  });

  it('falls back safely on corrupt storage', () => {
    localStorage.setItem(PREFERENCES_KEY, '{oops');
    run();
    expect(document.documentElement.dataset).toMatchObject({ direction: 'meadow', theme: 'light' });
  });
});
