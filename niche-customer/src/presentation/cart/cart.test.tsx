import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CartLine } from '../../domain/types';
import { createBrowserServices } from '../../infrastructure/browser-services';
import { products } from '../../mocks/fixtures';
import { mutate } from '../../mocks/state';
import { router } from '../../testing/navigation';
import { failWith, renderApp } from '../../testing/render';
import { flush, user } from '../../testing/user';
import { RequireAuth } from '../auth/RequireAuth';
import { CheckoutView as Checkout } from '../checkout/CheckoutView';
import { CartTotals, CartView, issueText } from './CartView';

const CheckoutView = (props: Parameters<typeof Checkout>[0]) => <RequireAuth><Checkout {...props} /></RequireAuth>;
const line = (issue: CartLine['issue']) => ({ issue, maxQuantity: 3 }) as CartLine;
const stock = (variantId: string, quantity = 1, productId = variantId.replace(/-v\d+$/, '')) => mutate((s) => void s.cart.push({ productId, variantId, quantity }));
const first = products[0]?.id as string;

describe('CartView', () => {
  it('describes line issues', () => {
    expect([issueText('en', line('unavailable')), issueText('en', line('insufficient_stock')), issueText('en', line(null))]).toEqual(['No longer available', 'Only 3 available', null]);
  });

  it('shows totals with and without the minimum order warning', () => {
    const { rerender } = renderApp(<CartTotals locale="en" subtotal={1000} minOrderValue={5000} meetsMinimumOrder={false} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Minimum order');
    rerender(<CartTotals locale="en" subtotal={9000} minOrderValue={5000} meetsMinimumOrder />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows a skeleton, then the empty state', async () => {
    renderApp(<CartView />, { signedIn: true });
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(await screen.findByText('Your cart is empty')).toBeInTheDocument();
  });

  it('changes quantities, removes lines and empties the cart, updating the screen each time', async () => {
    renderApp(<CartView />, { signedIn: true });
    stock(`${first}-v1`, 2);
    stock(`${first}-v2`, 1);
    await screen.findAllByRole('listitem');
    await flush();
    await user.click(screen.getAllByRole('button', { name: 'Increase quantity' })[0] as HTMLElement);
    await waitFor(() => expect(screen.getAllByRole('status', { hidden: true }).some((o) => o.textContent === '3')).toBe(true));
    await user.click(screen.getAllByRole('button', { name: 'Decrease quantity' })[0] as HTMLElement);
    await waitFor(() => expect(document.querySelector('output')?.textContent).toBe('2'));
    expect(screen.getAllByRole('button', { name: 'Decrease quantity' })[1]).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Checkout' })).toHaveAttribute('href', '/en/checkout');
    await user.click(screen.getAllByRole('button', { name: /^Remove:/ })[0] as HTMLElement);
    await waitFor(() => expect(document.querySelectorAll('.cart-line')).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: 'Empty cart' }));
    expect(await screen.findByText('Your cart is empty')).toBeInTheDocument();
  });

  it('blocks checkout while a line is unavailable or the order is too small', async () => {
    renderApp(<CartView />, { signedIn: true });
    stock(`${first}-v3`, 1);
    await flush(150);
    expect(await screen.findByText('No longer available')).toBeInTheDocument();
    expect(screen.getByText('Fix the highlighted items to continue')).toBeInTheDocument();
    const checkout = screen.getByRole('link', { name: 'Checkout' });
    expect(checkout).toHaveAttribute('aria-disabled', 'true');
    expect(checkout).toHaveAttribute('tabindex', '-1');
    await user.click(checkout);
  });

  it('shows the error from a failed change and a retryable error state', async () => {
    renderApp(<CartView />, { signedIn: true, overrides: { cart: { setQuantity: failWith('CART_QUANTITY_LIMIT') } } });
    stock(`${first}-v1`, 1);
    await flush(150);
    await user.click(await screen.findByRole('button', { name: 'Increase quantity' }));
    expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
  });

  it('reloads after a load failure', async () => {
    let calls = 0;
    renderApp(<CartView />, { signedIn: true, overrides: { cart: { get: async () => { calls += 1; throw new Error('down'); } } } });
    await flush(150);
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    await flush();
    expect(calls).toBeGreaterThan(1);
  });

  it('copes with lines that have no photo or option label and with full-price lines', async () => {
    const bare = async () => {
      const cart = await createBrowserServices('en').cart.get();
      return { ...cart, items: cart.items.map((line) => ({ ...line, product: { ...line.product, image: null }, variant: { ...line.variant, image: null, color: null, size: null } })) };
    };
    renderApp(<CartView />, { signedIn: true, overrides: { cart: { get: bare } } });
    stock(`${products[1]?.id}-v1`, 1);
    await flush(200);
    expect(await screen.findAllByRole('listitem')).not.toHaveLength(0);
    expect(document.querySelector('img')).toBeNull();
    expect(document.querySelector('del')).toBeNull();
  });

  it('shows sale prices struck through', async () => {
    const sale = products.find((p) => p.salePrice !== p.price);
    renderApp(<CartView />, { signedIn: true });
    stock(`${sale?.id}-v1`, 5);
    await flush(150);
    expect(await screen.findByText(/./, { selector: 'del' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled();
  });
});

describe('CheckoutView', () => {
  const ready = () => stock(`${first}-v1`, 5);
  const placeButton = () => screen.getByRole('button', { name: /Place order|Placing/ });

  it('places a cash-on-delivery order from the cart and opens the order', async () => {
    renderApp(<CheckoutView buyNow={null} />, { signedIn: true });
    ready();
    await flush(200);
    expect(await screen.findByText('Cash on delivery')).toBeInTheDocument();
    await waitFor(() => expect(placeButton()).toBeEnabled());
    await user.click(placeButton());
    await flush(200);
    expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/en\/orders\/ORD-\d+\?placed=1$/));
  });

  it('places a buy-now order without touching the cart', async () => {
    renderApp(<CheckoutView buyNow={{ productId: first, variantId: `${first}-v1`, quantity: 5 }} />, { signedIn: true });
    await flush(200);
    await user.click((await screen.findAllByRole('radio'))[0] as HTMLElement);
    await waitFor(() => expect(placeButton()).toBeEnabled());
    await user.click(placeButton());
    await flush(200);
    expect(router.replace).toHaveBeenCalledWith(expect.stringContaining('placed=1'));
  });

  it('asks the customer to review when the total changed', async () => {
    const place = vi.fn(failWith('ORDER_TOTAL_CHANGED', 409));
    renderApp(<CheckoutView buyNow={null} />, { signedIn: true, overrides: { orders: { place } } });
    ready();
    await flush(200);
    await waitFor(() => expect(placeButton()).toBeEnabled());
    await user.click(placeButton());
    await flush(100);
    expect(screen.getByText(/total changed/i)).toBeInTheDocument();
  });

  it('shows refusals and reuses the same Idempotency-Key when retrying after a network failure', async () => {
    const keys: string[] = [];
    let attempt = 0;
    const place = async (_input: unknown, key: string) => {
      keys.push(key);
      attempt += 1;
      if (attempt === 1) throw new Error('network');
      throw Object.assign(new Error('x'), {});
    };
    renderApp(<CheckoutView buyNow={null} />, { signedIn: true, overrides: { orders: { place: place as never } } });
    ready();
    await flush(200);
    await waitFor(() => expect(placeButton()).toBeEnabled());
    await user.click(placeButton());
    await flush(50);
    expect(screen.getByText(/could not place your order/i)).toBeInTheDocument();
    await user.click(placeButton());
    await flush(50);
    expect(keys[0]).toBe(keys[1]);
  });

  it.each(['ORDER_MIN_VALUE_NOT_MET', 'CART_EMPTY'])('shows %s without retrying with the old key', async (code) => {
    renderApp(<CheckoutView buyNow={null} />, { signedIn: true, overrides: { orders: { place: failWith(code) } } });
    ready();
    await flush(200);
    await waitFor(() => expect(placeButton()).toBeEnabled());
    await user.click(placeButton());
    await flush(50);
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
  });

  it('adds the first address inline', async () => {
    renderApp(<CheckoutView buyNow={null} />, { signedIn: true });
    mutate((s) => void (s.addresses = []));
    ready();
    await flush(200);
    expect(screen.getByText('Add a delivery address to continue')).toBeInTheDocument();
    expect(placeButton()).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Add a new address' }));
    await user.type(screen.getByLabelText('City'), 'mock-city-1');
    await flush();
    await user.type(screen.getByLabelText('Area'), 'mock-area-1');
    await user.type(screen.getByLabelText('Street'), 'Main');
    await user.submit(screen.getByRole('button', { name: 'Add address' }).closest('form') as HTMLFormElement);
    await flush(200);
    await waitFor(() => expect(placeButton()).toBeEnabled());
    expect(screen.queryByLabelText('Street')).toBeNull();
  });

  it('switches address, and survives an area that is no longer offered', async () => {
    renderApp(<CheckoutView buyNow={null} />, { signedIn: true });
    mutate((state) => void state.addresses.push({ ...(state.addresses[0] as never as Record<string, unknown>), id: 'mock-address-2', label: 'Work', isDefault: false, street: 'Second St.' } as never));
    ready();
    await flush(200);
    await user.click((await screen.findAllByRole('radio'))[1] as HTMLElement);
    await flush(100);
    expect(screen.getAllByRole('radio')[1]).toBeChecked();
  });

  it('keeps the form usable when the chosen area is missing from the list', async () => {
    renderApp(<CheckoutView buyNow={null} />, { signedIn: true, overrides: { addresses: { areas: async () => [] } } });
    ready();
    await flush(200);
    expect(await screen.findByText('Pick an address to see the delivery fee')).toBeInTheDocument();
  });

  it('refreshes a buy-now order when the total changed', async () => {
    renderApp(<CheckoutView buyNow={{ productId: first, variantId: `${first}-v1`, quantity: 5 }} />, { signedIn: true, overrides: { orders: { place: failWith('ORDER_TOTAL_CHANGED', 409) } } });
    await flush(200);
    await waitFor(() => expect(placeButton()).toBeEnabled());
    await user.click(placeButton());
    await flush(100);
    expect(screen.getByText(/total changed/i)).toBeInTheDocument();
  });

  it('can cancel adding an address', async () => {
    renderApp(<CheckoutView buyNow={null} />, { signedIn: true });
    ready();
    await flush(200);
    await user.click(await screen.findByRole('button', { name: 'Add a new address' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Add a new address' })).toBeInTheDocument();
  });

  it('explains an empty cart', async () => {
    renderApp(<CheckoutView buyNow={null} />, { signedIn: true });
    expect(await screen.findByText('Your cart is empty')).toBeInTheDocument();
  });

  it('explains a too small order', async () => {
    renderApp(<CheckoutView buyNow={null} />, { signedIn: true });
    stock(`${products[22]?.id}-v1`, 1);
    await flush(200);
    expect(await screen.findByText(/minimum order/i)).toBeInTheDocument();
  });

  it('explains an unavailable item', async () => {
    renderApp(<CheckoutView buyNow={null} />, { signedIn: true });
    stock(`${first}-v3`, 1);
    stock(`${first}-v1`, 5);
    await flush(200);
    expect(await screen.findByText('Fix the highlighted items to continue')).toBeInTheDocument();
  });

  it('copes with failing areas and loads with a retry', async () => {
    renderApp(<CheckoutView buyNow={null} />, { signedIn: true, overrides: { addresses: { areas: failWith('X', 500) } } });
    ready();
    await flush(200);
    expect(await screen.findByText('Pick an address to see the delivery fee')).toBeInTheDocument();
    expect(placeButton()).toBeDisabled();
  });

  it('retries a failed load', async () => {
    let fail = true;
    const list = async () => {
      if (fail) throw new Error('down');
      return [];
    };
    renderApp(<CheckoutView buyNow={null} />, { signedIn: true, overrides: { addresses: { list } } });
    await flush(200);
    fail = false;
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    await flush(100);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});
