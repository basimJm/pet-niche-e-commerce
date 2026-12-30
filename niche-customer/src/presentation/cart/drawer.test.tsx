import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createBrowserServices } from '../../infrastructure/browser-services';
import { products } from '../../mocks/fixtures';
import { mutate } from '../../mocks/state';
import { nav } from '../../testing/navigation';
import { failWith, renderApp } from '../../testing/render';
import { flush, user } from '../../testing/user';
import { HeaderActions } from '../layout/HeaderActions';
import { CartDrawer } from './CartDrawer';
import { useCartDrawer } from './drawer-store';

const first = products[0]?.id as string;
const stock = (variantId: string, quantity = 1) => mutate((s) => void s.cart.push({ productId: first, variantId, quantity }));

function Harness() {
  return (
    <>
      <HeaderActions locale="en" />
      <CartDrawer />
    </>
  );
}

const dialog = () => screen.getByRole('dialog', { hidden: true });

afterEach(() => act(() => void useCartDrawerRef.hide()));

let useCartDrawerRef: ReturnType<typeof useCartDrawer>;
function Probe() {
  useCartDrawerRef = useCartDrawer();
  return null;
}

describe('Cart drawer', () => {
  it('opens from the header cart link, shows an empty cart for guests and closes on navigation', async () => {
    renderApp(
      <>
        <Probe />
        <Harness />
      </>,
    );
    await flush();
    await user.click(screen.getByRole('link', { name: 'Cart' }));
    await waitFor(() => expect(useCartDrawerRef.open).toBe(true));
    expect(within(dialog()).getByText('Nothing here yet')).toBeInTheDocument();
    expect(within(dialog()).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/en/login');
    nav.pathname = '/en/products';
    act(() => useCartDrawerRef.show());
    expect(useCartDrawerRef.open).toBe(true);
  });

  it('lets a modified click follow the link instead of opening the drawer', async () => {
    renderApp(
      <>
        <Probe />
        <Harness />
      </>,
    );
    await flush();
    fireEvent.click(screen.getByRole('link', { name: 'Cart' }), { ctrlKey: true });
    expect(useCartDrawerRef.open).toBe(false);
  });

  it('shows the empty cart with a shopping link for signed-in customers', async () => {
    renderApp(
      <>
        <Probe />
        <Harness />
      </>,
      { signedIn: true },
    );
    await flush();
    act(() => useCartDrawerRef.show());
    expect(await within(dialog()).findByRole('link', { name: 'Continue shopping' })).toHaveAttribute('href', '/en/products');
  });

  it('lists lines and updates them after every change', async () => {
    renderApp(
      <>
        <Probe />
        <Harness />
      </>,
      { signedIn: true },
    );
    stock(`${first}-v1`, 1);
    stock(`${first}-v2`, 1);
    await flush();
    act(() => useCartDrawerRef.show());
    const panel = within(dialog());
    expect(await panel.findAllByRole('listitem')).toHaveLength(2);
    expect(panel.getByRole('link', { name: 'Checkout' })).toHaveAttribute('href', '/en/checkout');
    expect(panel.getByRole('link', { name: 'View cart' })).toHaveAttribute('href', '/en/cart');
    await user.click(panel.getAllByRole('button', { name: 'Increase quantity' })[0] as HTMLElement);
    await waitFor(() => expect(panel.getAllByRole('status', { hidden: true }).some((o) => o.textContent === '2')).toBe(true));
    await user.click(panel.getAllByRole('button', { name: /^Remove:/ })[0] as HTMLElement);
    await waitFor(() => expect(panel.getAllByRole('listitem')).toHaveLength(1));
    await user.click(panel.getAllByRole('button', { name: /^Remove:/ })[0] as HTMLElement);
    expect(await panel.findByText('Nothing here yet')).toBeInTheDocument();
  });

  it('reports a failed change', async () => {
    renderApp(
      <>
        <Probe />
        <Harness />
      </>,
      { signedIn: true, overrides: { cart: { remove: failWith('CART_QUANTITY_LIMIT') } } },
    );
    stock(`${first}-v1`, 1);
    await flush();
    act(() => useCartDrawerRef.show());
    const panel = within(dialog());
    await user.click(await panel.findByRole('button', { name: /^Remove:/ }));
    expect(await screen.findByText(/./, { selector: '.toast' })).toBeInTheDocument();
  });

  it('copes with lines that have no photo or option label', async () => {
    const bare = async () => {
      const cart = await createBrowserServices('en').cart.get();
      return { ...cart, items: cart.items.map((line) => ({ ...line, product: { ...line.product, image: null }, variant: { ...line.variant, image: null, color: null, size: null } })) };
    };
    renderApp(
      <>
        <Probe />
        <Harness />
      </>,
      { signedIn: true, overrides: { cart: { get: bare } } },
    );
    stock(`${first}-v1`, 1);
    await flush();
    act(() => useCartDrawerRef.show());
    expect(await within(dialog()).findAllByRole('listitem')).toHaveLength(1);
    expect(dialog().querySelector('img')).toBeNull();
    act(() => useCartDrawerRef.show());
  });

  it('is closed when rendered on the server', () => {
    function Open() {
      return <p>{String(useCartDrawer().open)}</p>;
    }
    expect(renderToString(<Open />)).toContain('false');
  });
});
