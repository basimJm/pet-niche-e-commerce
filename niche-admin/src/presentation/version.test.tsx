import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isNewVersion } from '../application/version';
import { ui } from '../infrastructure/config';
import { navigationMock } from '../testing/navigation';
import { AppProviders } from './context';
import { VersionWatcher } from './VersionWatcher';

describe('isNewVersion', () => {
  it('is true only for a different non-empty build id', () => {
    expect(isNewVersion('a', { buildId: 'b' })).toBe(true);
    expect(isNewVersion('a', { buildId: 'a' })).toBe(false);
    expect(isNewVersion('a', { buildId: '' })).toBe(false);
    expect(isNewVersion('a', { buildId: 3 })).toBe(false);
    expect(isNewVersion('a', {})).toBe(false);
    expect(isNewVersion('a', null)).toBe(false);
    expect(isNewVersion('a', 'a')).toBe(false);
  });
});

describe('VersionWatcher', () => {
  const reload = vi.fn();
  let remote: () => Promise<unknown>;

  const mount = () => {
    const tree = () => (
      <AppProviders locale="en">
        <VersionWatcher />
      </AppProviders>
    );
    const view = render(tree());
    return { ...view, again: () => view.rerender(tree()) };
  };
  const tick = () => act(async () => void (await vi.advanceTimersByTimeAsync(ui.versionPollMs)));

  beforeEach(() => {
    vi.useFakeTimers();
    reload.mockReset();
    vi.stubGlobal('location', { ...window.location, reload });
    remote = async () => ({ buildId: 'dev' });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => remote() })));
    navigationMock.pathname = '/en';
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('stays silent while the build is the same, offline or failing', async () => {
    mount();
    await tick();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))));
    await tick();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    await tick();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('announces a new deployment and reloads on request', async () => {
    remote = async () => ({ buildId: 'next' });
    mount();
    await tick();
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(reload).toHaveBeenCalledOnce();
    expect(screen.getByRole('status')).toHaveTextContent('A new version of the admin is available');
  });

  it('reloads on the next navigation when nothing is unsaved', async () => {
    remote = async () => ({ buildId: 'next' });
    const view = mount();
    await tick();
    expect(reload).not.toHaveBeenCalled();
    navigationMock.pathname = '/en/orders';
    view.again();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('keeps unsaved input until it is submitted', async () => {
    remote = async () => ({ buildId: 'next' });
    const view = mount();
    fireEvent.input(document.body);
    await tick();
    navigationMock.pathname = '/en/orders';
    view.again();
    expect(reload).not.toHaveBeenCalled();
    fireEvent.input(document.body);
    fireEvent.submit(document.body);
    navigationMock.pathname = '/en/products';
    view.again();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('checks again when the tab becomes visible', async () => {
    remote = async () => ({ buildId: 'next' });
    mount();
    fireEvent(document, new Event('visibilitychange'));
    await act(async () => void (await vi.advanceTimersByTimeAsync(1)));
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('does not check while hidden', async () => {
    remote = async () => ({ buildId: 'next' });
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    mount();
    fireEvent(document, new Event('visibilitychange'));
    await act(async () => void (await vi.advanceTimersByTimeAsync(1)));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    visibility.mockRestore();
  });
});
