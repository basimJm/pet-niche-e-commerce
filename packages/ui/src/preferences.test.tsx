import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { PreferencesControl } from './PreferencesControl';
import { PREFERENCES_KEY, preferencesScript } from './preferences';

describe('PreferencesControl', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.dataset.direction = 'hearth';
    document.documentElement.dataset.theme = 'dark';
  });

  it('reads the current preferences, toggles the theme and stores it', () => {
    render(<PreferencesControl locale="en" />);
    fireEvent.click(screen.getByRole('button', { name: 'Theme: Light' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(JSON.parse(localStorage.getItem(PREFERENCES_KEY) as string)).toEqual({ direction: 'hearth', theme: 'light' });
    expect(screen.getByRole('button', { name: 'Theme: Dark' })).toBeInTheDocument();
  });

  it('keeps defaults when the page has no valid preferences', () => {
    delete document.documentElement.dataset.direction;
    document.documentElement.dataset.theme = 'bogus';
    render(<PreferencesControl locale="ar" />);
    expect(screen.getByRole('button', { name: 'المظهر: داكن' })).toBeInTheDocument();
  });
});

describe('preferences script', () => {
  const run = () => new Function(preferencesScript)();

  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.direction;
    delete document.documentElement.dataset.theme;
    window.matchMedia = ((query: string) => ({ matches: query.includes('dark') })) as typeof window.matchMedia;
  });

  it('uses storage, then the OS scheme', () => {
    run();
    expect(document.documentElement.dataset).toMatchObject({ direction: 'hearth', theme: 'dark' });
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ direction: 'bogus', theme: 'light' }));
    run();
    expect(document.documentElement.dataset).toMatchObject({ direction: 'hearth', theme: 'light' });
  });

  it('falls back safely on corrupt storage', () => {
    localStorage.setItem(PREFERENCES_KEY, '{oops');
    run();
    expect(document.documentElement.dataset).toMatchObject({ direction: 'hearth', theme: 'light' });
  });
});

