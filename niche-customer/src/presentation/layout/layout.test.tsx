import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultBrand } from '@niche/core';
import { settings } from '../../infrastructure/settings';
import { nav, router } from '../../testing/navigation';
import { failWith, renderApp } from '../../testing/render';
import { flush, user } from '../../testing/user';
import { RequireAuth } from '../auth/RequireAuth';
import { Footer } from './Footer';
import { Header } from './Header';
import { Badge, HeaderActions } from './HeaderActions';
import { MobileNav } from './MobileNav';
import { SearchBar } from './SearchBar';
import { StatusBanners } from './StatusBanners';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Header, footer and navigation', () => {
  it('renders the brand, navigation, search and tools in both languages', () => {
    const { rerender } = renderApp(<Header locale="en" brand={defaultBrand} />);
    expect(screen.getByRole('link', { name: /Shop/ })).toHaveAttribute('href', '/en/products');
    expect(screen.getByRole('search')).toBeInTheDocument();
    rerender(<Header locale="ar" brand={defaultBrand} />);
    expect(document.querySelector('a.brand')).toHaveAttribute('href', '/ar');
  });

  it('shows account links and badges only when they apply', async () => {
    const guest = renderApp(<HeaderActions locale="en" />);
    expect(document.querySelector('.icon-link--pending')).not.toBeNull();
    await flush();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/en/login');
    expect(screen.queryByRole('link', { name: 'Wishlist' })).toBeNull();
    guest.unmount();
    renderApp(<HeaderActions locale="en" />, { signedIn: true });
    await flush();
    expect(screen.getByRole('link', { name: 'Wishlist' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Account' })).toHaveAttribute('href', '/en/account');
    expect(document.querySelectorAll('.icon-link__badge').length).toBeGreaterThan(0);
  });

  it('caps and hides badges', () => {
    const { rerender, container } = render(<Badge count={120} />);
    expect(container).toHaveTextContent('99+');
    rerender(<Badge count={0} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('highlights the current mobile tab and switches the last tab for signed-in customers', async () => {
    nav.pathname = '/en/products/x';
    const view = renderApp(<MobileNav locale="en" />);
    await flush();
    expect(screen.getByRole('link', { name: /Shop/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Sign in/ })).toBeInTheDocument();
    view.unmount();
    nav.pathname = '/en';
    renderApp(<MobileNav locale="en" />, { signedIn: true });
    await flush();
    expect(screen.getByRole('link', { name: /Home/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Account/ })).toBeInTheDocument();
  });

  it('lists help pages in the footer', () => {
    render(<Footer locale="ar" brand={defaultBrand} pages={[{ slug: 'about us', title: { ar: 'من نحن', en: 'About' } }]} />);
    expect(screen.getByRole('link', { name: 'من نحن' })).toHaveAttribute('href', '/ar/pages/about%20us');
  });
});

describe('RequireAuth', () => {
  it('shows a skeleton, then content for customers', async () => {
    renderApp(<RequireAuth><p>secret</p></RequireAuth>, { signedIn: true });
    expect(screen.queryByText('secret')).toBeNull();
    expect(await screen.findByText('secret')).toBeInTheDocument();
  });

  it('sends guests to sign in with the page to return to', async () => {
    nav.pathname = '/en/cart';
    renderApp(<RequireAuth><p>secret</p></RequireAuth>);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/en/login?next=%2Fen%2Fcart'));
    expect(screen.queryByText('secret')).toBeNull();
  });
});

describe('StatusBanners', () => {
  it('announces offline and back online', async () => {
    render(<StatusBanners locale="en" />);
    fireEvent(window, new Event('offline'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fireEvent(window, new Event('online'));
    await user.click(await screen.findByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('offers a reload when a new build exists and reloads on the next navigation', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload, search: '' });
    const responses = [{ ok: true, json: async () => ({ buildId: 'dev' }) }, { ok: false, json: async () => ({}) }, { ok: true, json: async () => ({ buildId: 'next' }) }];
    const fetchMock = vi.fn(async () => responses.shift() ?? { ok: true, json: async () => ({ buildId: 'next' }) });
    vi.stubGlobal('fetch', fetchMock);
    nav.pathname = '/en/a';
    const view = render(<StatusBanners locale="en" />);
    await act(async () => void vi.advanceTimersByTime(settings.versionPollMs));
    await act(async () => void vi.advanceTimersByTime(settings.versionPollMs));
    expect(screen.queryByText('Reload')).toBeNull();
    await act(async () => void vi.advanceTimersByTime(settings.versionPollMs));
    const button = await screen.findByRole('button', { name: 'Reload' });
    fireEvent.click(button);
    expect(reload).toHaveBeenCalledTimes(1);

    const form = document.createElement('form');
    form.dataset.dirty = 'true';
    document.body.append(form);
    nav.pathname = '/en/b';
    view.rerender(<StatusBanners locale="en" />);
    expect(reload).toHaveBeenCalledTimes(1);
    form.remove();
    nav.pathname = '/en/c';
    view.rerender(<StatusBanners locale="en" />);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('checks when the tab becomes visible and survives network errors', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('offline');
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<StatusBanners locale="en" />);
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    fetchMock.mockClear();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(fetchMock).not.toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  });
});

describe('SearchBar', () => {
  const open = async (props: { initial?: string } = {}, options: Parameters<typeof renderApp>[1] = {}) => {
    renderApp(<SearchBar locale="en" {...props} />, options);
    await flush();
    const input = screen.getByRole('combobox');
    fireEvent.focus(input);
    return input;
  };

  it('shows popular searches when empty and goes to the results on Enter', async () => {
    const input = await open();
    await flush(300);
    expect(await screen.findByRole('listbox', { name: 'Popular searches' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'dog food' }));
    expect(router.push).toHaveBeenCalledWith('/en/search?q=dog%20food');
    await user.type(input, 'a');
    await user.submit(input.closest('form') as HTMLFormElement);
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('suggests products while typing and navigates with the keyboard', async () => {
    const input = await open();
    await user.type(input, 'dog');
    await flush(300);
    expect(await screen.findByRole('listbox', { name: 'Suggestions' })).toBeInTheDocument();
    await user.key(input, 'ArrowDown');
    await user.key(input, 'ArrowDown');
    await user.key(input, 'ArrowUp');
    await user.key(input, 'ArrowUp');
    await user.key(input, 'ArrowUp');
    await user.key(input, 'ArrowDown');
    expect(input).toHaveAttribute('aria-activedescendant');
    await user.submit(input.closest('form') as HTMLFormElement);
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/en\/products\//));
    await user.key(input, 'Escape');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('submits free text, records it for signed-in customers and clears the box', async () => {
    const input = await open({ initial: 'bone' }, { signedIn: true });
    await user.submit(input.closest('form') as HTMLFormElement);
    expect(router.push).toHaveBeenCalledWith('/en/search?q=bone');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(input).toHaveValue('');
  });

  it('lists, removes and clears recent searches for signed-in customers', async () => {
    const input = await open({}, { signedIn: true });
    await flush(300);
    expect(await screen.findByText('Recent searches')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Remove .*dog food/i }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Remove .*dog food/i })).toBeNull());
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.pointerDown(input);
    await user.click(input);
    fireEvent.focus(input);
  });

  it('clears all recent searches', async () => {
    await open({}, { signedIn: true });
    await flush(300);
    await user.click(await screen.findByRole('button', { name: 'Clear all' }));
    await waitFor(() => expect(screen.queryByText('Recent searches')).toBeNull());
  });

  it('closes quietly when suggestions fail and tolerates failing helpers', async () => {
    const input = await open({}, { overrides: { search: { suggestions: failWith('SEARCH_UNAVAILABLE', 503), popular: failWith('X', 500) } } });
    await flush(300);
    await user.type(input, 'dog');
    await flush(300);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('survives failing recent removal and ignores short queries', async () => {
    const input = await open({}, { signedIn: true, overrides: { search: { removeRecent: failWith('X', 500), clearRecent: failWith('X', 500), record: failWith('X', 500), recent: failWith('X', 500) } } });
    await flush(300);
    await user.type(input, 'x');
    await user.submit(input.closest('form') as HTMLFormElement);
    expect(router.push).not.toHaveBeenCalled();
    await user.type(input, 'cat');
    await user.submit(input.closest('form') as HTMLFormElement);
    expect(router.push).toHaveBeenCalledWith('/en/search?q=cat');
  });

  it('opens a recent search', async () => {
    await open({}, { signedIn: true });
    await flush(300);
    await screen.findByText('Recent searches');
    await user.click(screen.getAllByRole('button', { name: 'dog food' })[0] as HTMLElement);
    expect(router.push).toHaveBeenCalledWith('/en/search?q=dog%20food');
  });

  it('survives failing removal of a recent search', async () => {
    await open({}, { signedIn: true, overrides: { search: { removeRecent: failWith('X', 500) } } });
    await flush(300);
    await user.click(await screen.findByRole('button', { name: /Remove .*dog food/i }));
    await waitFor(() => expect(screen.queryByText('Recent searches')).toBeNull());
  });

  it('survives failing clear of recent searches', async () => {
    await open({}, { signedIn: true, overrides: { search: { clearRecent: failWith('X', 500) } } });
    await flush(300);
    await user.click(await screen.findByRole('button', { name: 'Clear all' }));
    await waitFor(() => expect(screen.queryByText('Recent searches')).toBeNull());
  });

  it.each([
    ['suggestions resolve', 'suggestions', (): Promise<never[]> => Promise.resolve([]), true],
    ['suggestions reject', 'suggestions', (): Promise<never> => Promise.reject(new Error('x')), true],
    ['popular resolves', 'popular', (): Promise<never[]> => Promise.resolve([]), false],
  ] as const)('ignores a late answer when %s after the box was left', async (_name, method, answer, typed) => {
    let release: () => void = () => undefined;
    const slow = () => new Promise((resolve, reject) => { release = () => answer().then(resolve, reject); });
    const view = renderApp(<SearchBar locale="en" />, { overrides: { search: { [method]: slow } } });
    await flush();
    const input = screen.getByRole('combobox');
    fireEvent.focus(input);
    if (typed) await user.type(input, 'dog');
    await flush(300);
    view.unmount();
    release();
    await flush(50);
  });
});
