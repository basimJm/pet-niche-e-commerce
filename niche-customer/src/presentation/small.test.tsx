import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { flush, user as userEvent } from '../testing/user';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, NetworkError } from '@niche/core';
import { failWith, renderApp } from '../testing/render';
import { nav, router } from '../testing/navigation';
import { Markdown } from './Markdown';
import { Pager } from './Pager';
import { WishlistButton } from './WishlistButton';
import { Breadcrumb } from './catalog/Breadcrumb';
import { CatalogSkeleton } from './catalog/CatalogSkeleton';
import { Pagination, pageWindow } from './catalog/Pagination';
import { LinkInterceptor } from './layout/LinkInterceptor';
import { LocaleSwitch } from './layout/LocaleSwitch';
import { statusLabel } from './orders/status';
import { Stars } from './product/Stars';
import { Async, ListSkeleton } from './states/Async';
import { ServerError } from './states/ServerError';
import { useLoad } from './hooks/useLoad';
import { useAction, useToast } from './providers/AppProviders';

describe('Markdown', () => {
  it('renders every supported block and inline as React elements', () => {
    const { container } = render(<Markdown source={'# Title\n\nSome **bold** and *soft* and `code`  \nnext line [ok](https://a.test) [rel](/products)\n\n> quote\n\n---\n\n- one\n- two\n\n1. first\n2. second'} />);
    expect(screen.getByRole('heading', { name: 'Title' })).toBeInTheDocument();
    for (const tag of ['strong', 'em', 'code', 'br', 'blockquote', 'hr', 'ul', 'ol']) expect(container.querySelector(tag)).not.toBeNull();
    expect(container.querySelector('a[href="https://a.test"]')).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(container.querySelector('a[href="/products"]')).not.toHaveAttribute('rel');
  });

  it('never creates elements from raw HTML or dangerous links', () => {
    const { container } = render(<Markdown source={'<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[bad](javascript:alert(1))'} />);
    expect(container.querySelector('script, img')).toBeNull();
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
  });
});

describe('Pager and Pagination', () => {
  it('pages client lists and hides itself for one page', async () => {
    const onPage = vi.fn();
    const { rerender } = renderApp(<Pager meta={{ page: 2, limit: 10, total: 30, totalPages: 3 }} onPage={onPage} />);
    await userEvent.click(screen.getByRole('button', { name: 'Previous' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onPage.mock.calls).toEqual([[1], [3]]);
    rerender(<Pager meta={{ page: 1, limit: 10, total: 30, totalPages: 3 }} onPage={onPage} />);
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    rerender(<Pager meta={{ page: 3, limit: 10, total: 30, totalPages: 3 }} onPage={onPage} />);
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    rerender(<Pager meta={{ page: 1, limit: 10, total: 3, totalPages: 1 }} onPage={onPage} />);
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('builds a page window with gaps and renders links', () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
    expect(pageWindow(2, 4)).toEqual([1, 2, 3, 4]);
    const { rerender } = render(<Pagination locale="en" current={5} total={10} href={(p) => `/p?page=${p}`} />);
    expect(screen.getByRole('link', { name: 'Previous' })).toHaveAttribute('href', '/p?page=4');
    expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute('href', '/p?page=6');
    expect(screen.getByRole('link', { name: /Page 5/ })).toHaveAttribute('aria-current', 'page');
    rerender(<Pagination locale="en" current={1} total={2} href={(p) => `/p?page=${p}`} />);
    expect(screen.queryByRole('link', { name: 'Previous' })).toBeNull();
    rerender(<Pagination locale="en" current={2} total={2} href={(p) => `/p?page=${p}`} />);
    expect(screen.queryByRole('link', { name: 'Next' })).toBeNull();
    rerender(<Pagination locale="en" current={1} total={1} href={() => '/'} />);
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});

describe('WishlistButton', () => {
  it('sends guests to sign in and keeps the current page for after', async () => {
    nav.pathname = '/en/products/x';
    renderApp(<WishlistButton productId="mock-product-1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Save to wishlist' }));
    expect(router.push).toHaveBeenCalledWith(expect.stringContaining('/en/login?next=%2Fen%2Fproducts%2Fx'));
  });

  it('toggles for signed-in customers and reports failures', async () => {
    renderApp(<WishlistButton productId="mock-product-1" />, { signedIn: true });
    await flush();
    const save = await screen.findByRole('button', { name: 'Save to wishlist' });
    await userEvent.click(save);
    expect(await screen.findByRole('button', { name: 'Remove from wishlist' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Remove from wishlist' }));
    expect(await screen.findByRole('button', { name: 'Save to wishlist' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows an error toast when saving fails', async () => {
    renderApp(<WishlistButton productId="mock-product-1" />, { signedIn: true, overrides: { wishlist: { add: failWith('RESOURCE_NOT_FOUND', 404) } } });
    await flush();
    await userEvent.click(await screen.findByRole('button', { name: 'Save to wishlist' }));
    expect(await screen.findByText(/./, { selector: '.toast[data-kind="error"]' })).toBeInTheDocument();
  });
});

describe('small server components', () => {
  it('renders breadcrumbs with the last item as the current page', () => {
    render(<Breadcrumb locale="en" items={[{ name: 'Home', href: '/en' }, { name: 'Dogs', href: '/en/dogs' }, { name: 'Food' }]} />);
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/en');
    expect(screen.getByText('Food')).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });

  it('renders the catalog skeleton, stars and server errors', () => {
    const { container, rerender } = render(<CatalogSkeleton />);
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    rerender(<Stars locale="en" average={3.6} />);
    expect(screen.getByRole('img')).toBeInTheDocument();
    rerender(<ServerError locale="en" maintenance={false} retryHref="/en" />);
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute('href', '/en');
    rerender(<ServerError locale="ar" maintenance retryHref="/ar" />);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/ar');
  });

  it('labels order statuses and falls back for unknown ones', () => {
    expect(statusLabel('en', 'RECEIVED')).not.toBe('RECEIVED');
    expect(statusLabel('en', 'FUTURE_STATUS')).toBe('FUTURE_STATUS');
  });
});

describe('LocaleSwitch', () => {
  it('links to the other language keeping the query', async () => {
    nav.pathname = '/en/products';
    window.history.pushState({}, '', '/en/products?page=2');
    const { rerender } = render(<LocaleSwitch locale="en" />);
    await waitFor(() => expect(screen.getByRole('link')).toHaveAttribute('href', '/ar/products?page=2'));
    rerender(<LocaleSwitch locale="ar" />);
    expect(screen.getByRole('link')).toHaveAttribute('hreflang', 'en');
    window.history.pushState({}, '', '/');
  });
});

describe('LinkInterceptor', () => {
  const click = (a: HTMLAnchorElement, init: MouseEventInit = {}) => {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init });
    a.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const anchor = (href: string, attrs: Record<string, string> = {}) => {
    const a = document.createElement('a');
    a.href = href;
    for (const [k, v] of Object.entries(attrs)) a.setAttribute(k, v);
    a.textContent = 'x';
    document.body.append(a);
    return a;
  };

  it('routes internal clicks through the router and leaves the rest alone', () => {
    const view = render(<LinkInterceptor />);
    expect(click(anchor('/en/cart?x=1#h'))).toBe(true);
    expect(router.push).toHaveBeenCalledWith('/en/cart?x=1#h');
    router.push.mockClear();
    const skipped = [
      click(anchor('https://other.test/x')),
      click(anchor('/en/x', { target: '_blank' })),
      click(anchor('/en/x', { download: '' })),
      click(anchor('/en/x', { 'data-reload': '' })),
      click(anchor('/en/x'), { button: 1 }),
      click(anchor('/en/x'), { ctrlKey: true }),
      click(anchor(`${window.location.pathname}${window.location.search}#only-hash`)),
    ];
    expect(skipped).toEqual(Array(7).fill(false));
    const outside = document.createElement('div');
    document.body.append(outside);
    outside.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    document.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(router.push).not.toHaveBeenCalled();
    view.unmount();
    expect(click(anchor('/en/y'))).toBe(false);
    document.body.innerHTML = '';
  });
});

describe('Async and useLoad', () => {
  function Probe({ fail }: { fail: unknown }) {
    const { state, reload, retry, set } = useLoad(async () => {
      if (fail) throw fail;
      return 'data';
    }, [fail]);
    return (
      <>
        <button onClick={() => void reload()}>reload</button>
        <button onClick={() => set('replaced')}>set</button>
        <Async state={state} retry={() => void retry()}>{(d) => <p>{d}</p>}</Async>
      </>
    );
  }

  it('shows skeleton, data, replaced data and reloads without clearing', async () => {
    renderApp(<Probe fail={null} />);
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(await screen.findByText('data')).toBeInTheDocument();
    await userEvent.click(screen.getByText('set'));
    expect(screen.getByText('replaced')).toBeInTheDocument();
    await userEvent.click(screen.getByText('reload'));
    expect(await screen.findByText('data')).toBeInTheDocument();
  });

  it.each([
    [new ApiError('INTERNAL_ERROR', 'x', 500, [], undefined), 'Something went wrong'],
    [new ApiError('SERVICE_UNAVAILABLE', 'x', 503, [], undefined), 'right back'],
    [new NetworkError('x'), 'Something went wrong'],
  ])('shows an error state with retry', async (error, title) => {
    renderApp(<Probe fail={error} />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(document.body.textContent?.toLowerCase()).toContain(title.toLowerCase());
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('accepts a custom skeleton and rows', () => {
    const { rerender } = renderApp(<Async state={{ status: 'loading' }} retry={() => {}} skeleton={<p>custom</p>}>{() => null}</Async>);
    expect(screen.getByText('custom')).toBeInTheDocument();
    rerender(<ListSkeleton rows={2} />);
    expect(document.querySelector('[aria-busy="true"]')?.children).toHaveLength(2);
  });
});

describe('useAction and toasts', () => {
  function Probe() {
    const act2 = useAction();
    const toast = useToast();
    return (
      <>
        <button onClick={() => void act2(async () => 1, 'done')}>ok</button>
        <button onClick={() => void act2(async () => 1)}>silent</button>
        <button onClick={() => void act2(async () => { throw new Error('x'); })}>bad</button>
        <button onClick={() => toast('hello', 'info')}>info</button>
      </>
    );
  }
  it('reports success, errors and expires toasts', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderApp(<Probe />);
    fireEvent.click(screen.getByText('ok'));
    fireEvent.click(screen.getByText('silent'));
    fireEvent.click(screen.getByText('bad'));
    fireEvent.click(screen.getByText('info'));
    await waitFor(() => expect(document.querySelectorAll('.toast')).toHaveLength(3));
    await act(async () => void vi.advanceTimersByTime(20000));
    expect(document.querySelectorAll('.toast')).toHaveLength(0);
    vi.useRealTimers();
  });
});
