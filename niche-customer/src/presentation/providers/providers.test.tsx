import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApiError } from '@niche/core';
import { resetBackend, renderApp, failWith } from '../../testing/render';
import { flush, user } from '../../testing/user';
import { useAuth, useCart, useNotifications, useWishlist } from './AppProviders';
import { AppProviders } from './AppProviders';

function Probe() {
  const auth = useAuth();
  const cart = useCart();
  const wishlist = useWishlist();
  const notifications = useNotifications();
  const swallow = (run: () => Promise<unknown>) => () => void run().catch(() => undefined);
  return (
    <div>
      <p data-testid="state">{[auth.status, cart.status, cart.count, wishlist.ids.size, notifications.unread].join(' ')}</p>
      <button onClick={swallow(() => cart.add('mock-product-1', 'mock-product-1-v1', 1))}>add</button>
      <button onClick={swallow(() => cart.clear())}>clear</button>
      <button onClick={swallow(() => cart.reload())}>reload</button>
      <button onClick={swallow(() => wishlist.toggle('mock-product-1'))}>toggle</button>
      <button onClick={() => wishlist.forget('mock-product-2')}>forget</button>
      <button onClick={swallow(() => auth.signOutAll())}>out-all</button>
      <button onClick={swallow(() => auth.signOut())}>out</button>
      <button onClick={() => void notifications.refresh()}>refresh</button>
      <button onClick={() => notifications.set(0)}>zero</button>
    </div>
  );
}

const state = () => screen.getByTestId('state').textContent;
const press = async (name: string) => {
  await user.click(screen.getByRole('button', { name }));
  await flush(100);
};

describe('AppProviders', () => {
  it('refuses to be used without the provider', () => {
    expect(() => render(<Probe />)).toThrow('AppProviders is missing');
  });

  it('creates its own services by default and starts as a guest', async () => {
    resetBackend();
    render(<AppProviders locale="en"><Probe /></AppProviders>);
    await flush(100);
    expect(state()).toBe('guest idle 0 0 0');
  });

  it('becomes a guest when restoring the session fails', async () => {
    renderApp(<Probe />, { signedIn: true, overrides: { auth: { restore: failWith('X', 500) } } });
    await flush(100);
    expect(state()).toContain('guest');
  });

  it('keeps going when parts of the private data fail to load', async () => {
    renderApp(<Probe />, { signedIn: true, overrides: { cart: { get: failWith('X', 500) }, wishlist: { ids: failWith('X', 500) }, notifications: { unreadCount: failWith('X', 500) } } });
    await flush(100);
    expect(state()).toBe('authed error 0 0 0');
    await press('refresh');
    expect(state()).toBe('authed error 0 0 0');
  });

  it('loads private data, toggles the wishlist and forgets removed products', async () => {
    renderApp(<Probe />, { signedIn: true });
    await flush(100);
    expect(state()).toBe('authed ready 0 1 2');
    await press('toggle');
    expect(state()).toBe('authed ready 0 2 2');
    await press('toggle');
    await press('forget');
    expect(state()).toBe('authed ready 0 0 2');
    await press('zero');
    expect(state()).toBe('authed ready 0 0 0');
  });

  it('updates the cart after every mutation, clearing included', async () => {
    renderApp(<Probe />, { signedIn: true });
    await flush(100);
    await press('add');
    expect(state()).toBe('authed ready 1 1 2');
    await press('reload');
    await press('clear');
    expect(state()).toBe('authed ready 0 1 2');
  });

  it('signs out locally even when the server call fails', async () => {
    renderApp(<Probe />, { signedIn: true, overrides: { auth: { logout: failWith('X', 500), logoutAll: failWith('X', 500) } } });
    await flush(100);
    await press('out');
    expect(state()).toBe('guest idle 0 0 0');
  });

  it('signs out of every device', async () => {
    renderApp(<Probe />, { signedIn: true });
    await flush(100);
    await press('out-all');
    expect(state()).toBe('guest idle 0 0 0');
  });

  it('drops the session when the server answers 401', async () => {
    renderApp(<Probe />, { signedIn: true, overrides: { cart: { add: failWith('UNAUTHORIZED', 401) } } });
    await flush(100);
    await press('add');
    expect(state()).toBe('guest idle 0 0 0');
  });

  it.each([
    [401, 'guest idle 0 0 0'],
    [500, 'authed error 0 1 2'],
  ])('handles a %s while reloading the cart', async (status, expected) => {
    let calls = 0;
    const get = async () => {
      calls += 1;
      if (calls > 1) throw new ApiError('X', 'failed', status, [], undefined);
      return { items: [], itemCount: 0, subtotal: 0, total: 0, minOrderValue: 0, meetsMinimumOrder: true, checkoutReady: true } as never;
    };
    renderApp(<Probe />, { signedIn: true, overrides: { cart: { get } } });
    await flush(100);
    await press('reload');
    expect(state()).toBe(expected);
  });
});
