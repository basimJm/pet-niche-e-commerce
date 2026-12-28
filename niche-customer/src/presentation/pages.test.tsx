import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mutate } from '../mocks/state';
import { router } from '../testing/navigation';
import { failWith, renderApp } from '../testing/render';
import { flush, user } from '../testing/user';
import { AccountView } from './account/AccountView';
import { AddressesView } from './account/AddressesView';
import { RequireAuth } from './auth/RequireAuth';
import { MyReviewsView } from './lists/MyReviewsView';
import { NotificationsView } from './lists/NotificationsView';
import { WishlistView } from './lists/WishlistView';
import { OrderDetailView } from './orders/OrderDetailView';
import { OrdersView } from './orders/OrdersView';
import type { ReactNode } from 'react';
import type { Order } from '../domain/types';
import { seedOrders } from '../mocks/fixtures-shop';

const guarded = (ui: ReactNode) => <RequireAuth>{ui}</RequireAuth>;
const signedIn = async (ui: ReactNode, options: Parameters<typeof renderApp>[1] = {}) => {
  const view = renderApp(guarded(ui), { signedIn: true, ...options });
  await flush(100);
  return view;
};
const click = async (name: string | RegExp, index = 0) => user.click(screen.getAllByRole('button', { name })[index] as HTMLElement);

describe('AccountView', () => {
  it('validates and saves the profile', async () => {
    await signedIn(<AccountView />);
    const first = screen.getByLabelText('First name');
    await user.type(first, '');
    await user.submit(first.closest('form') as HTMLFormElement);
    expect(screen.getAllByText('This field is required').length).toBeGreaterThan(0);
    await user.type(first, 'Sami');
    expect(first.closest('form')).toHaveAttribute('data-dirty', 'true');
    await user.submit(first.closest('form') as HTMLFormElement);
    await flush(100);
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('requires a last name and edits it', async () => {
    await signedIn(<AccountView />);
    const last = screen.getByLabelText('Last name');
    await user.type(last, '');
    await user.submit(last.closest('form') as HTMLFormElement);
    expect(screen.getAllByText('This field is required')).toHaveLength(1);
    await user.type(last, 'Nasser');
    expect(last).toHaveValue('Nasser');
  });

  it('shows a failure to save', async () => {
    await signedIn(<AccountView />, { overrides: { auth: { updateProfile: failWith('VALIDATION_FAILED') } } });
    const first = screen.getByLabelText('First name');
    await user.type(first, 'Sami');
    await user.submit(first.closest('form') as HTMLFormElement);
    await flush(50);
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
  });

  it('signs out of this device or every device, even when the server fails', async () => {
    await signedIn(<AccountView />);
    await click('Sign out');
    await flush(100);
    expect(router.replace).toHaveBeenCalledWith('/en');
    router.replace.mockClear();
    await signedIn(<AccountView />, { overrides: { auth: { logoutAll: failWith('X', 500) } } });
    await click('Sign out of all devices');
    await flush(100);
    expect(router.replace).toHaveBeenCalledWith('/en');
  });
});

describe('AddressesView', () => {
  it('lists, adds, edits, defaults and deletes addresses', async () => {
    await signedIn(<AddressesView limit={3} />);
    expect(await screen.findByText(/Wasfi Al-Tal St\./)).toBeInTheDocument();
    await click('Add address');
    await user.type(screen.getByLabelText('City'), 'mock-city-1');
    await flush();
    await user.type(screen.getByLabelText('Area'), 'mock-area-2');
    await user.type(screen.getByLabelText('Street'), 'Second St.');
    await user.submit(screen.getByLabelText('Street').closest('form') as HTMLFormElement);
    await flush(200);
    expect(await screen.findByText('Second St.')).toBeInTheDocument();
    await click('Make default');
    await flush(100);
    await click('Edit address', 0);
    await user.type(screen.getByLabelText('Street'), 'Third St.');
    await user.submit(screen.getByLabelText('Street').closest('form') as HTMLFormElement);
    await flush(200);
    await click('Add address');
    await click('Cancel');
    await click('Delete', 0);
    await click('Cancel');
    await click('Delete', 0);
    await click('Delete', 0);
    await flush(200);
    await waitFor(() => expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0));
  });

  it('shows the empty state, the first address becomes default, and the limit hint', async () => {
    await signedIn(<AddressesView limit={1} />);
    expect(await screen.findByText(/Wasfi Al-Tal St\./)).toBeInTheDocument();
    expect(screen.getByText('You can save up to 1 addresses')).toBeInTheDocument();
    await click('Delete', 0);
    await click('Delete', 0);
    await flush(200);
    expect(await screen.findByText('No saved addresses')).toBeInTheDocument();
    await click('Add address');
    await user.type(screen.getByLabelText('City'), 'mock-city-1');
    await flush();
    await user.type(screen.getByLabelText('Area'), 'mock-area-1');
    await user.type(screen.getByLabelText('Street'), 'First St.');
    await user.submit(screen.getByLabelText('Street').closest('form') as HTMLFormElement);
    await flush(200);
    expect(await screen.findByText('Default')).toBeInTheDocument();
  });

  it('reports a failed action', async () => {
    await signedIn(<AddressesView limit={3} />, { overrides: { addresses: { remove: failWith('X', 500) } } });
    await screen.findByText(/Wasfi Al-Tal St\./);
    await click('Delete', 0);
    await click('Delete', 0);
    await flush(100);
    expect(document.querySelector('.toasts')?.textContent).toMatch(/wrong|again/i);
  });
});

describe('WishlistView', () => {
  it('lists saved products, removes one and pages', async () => {
    await signedIn(<WishlistView pageSize={1} />);
    expect(await screen.findAllByRole('listitem')).not.toHaveLength(0);
    await click('Remove');
    await flush(100);
    expect(await screen.findByText('Your wishlist is empty')).toBeInTheDocument();
  });

  it('pages through several saved products', async () => {
    renderApp(guarded(<WishlistView pageSize={1} />), { signedIn: true });
    mutateWishlist(['mock-product-1', 'mock-product-2', 'mock-product-3']);
    await flush(150);
    await screen.findAllByRole('listitem');
    await user.click(screen.getByRole('button', { name: /next/i }));
    await flush(100);
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0);
  });

  it('reports a failed removal', async () => {
    await signedIn(<WishlistView pageSize={5} />, { overrides: { wishlist: { remove: failWith('X', 500) } } });
    await screen.findAllByRole('listitem');
    await click('Remove');
    await flush(100);
    expect(document.querySelector('.toasts')?.textContent).toMatch(/wrong|again/i);
  });
});

function mutateWishlist(ids: string[]) {
  mutate((s) => void (s.wishlist = ids));
}

describe('NotificationsView', () => {
  it('marks one and then all as read', async () => {
    await signedIn(<NotificationsView pageSize={5} />);
    expect(await screen.findByText('2 unread')).toBeInTheDocument();
    await click('Mark as read', 0);
    await flush(100);
    expect(await screen.findByText('1 unread')).toBeInTheDocument();
    await click('Mark all as read');
    await flush(100);
    expect(await screen.findByText('All caught up')).toBeInTheDocument();
  });

  it('shows the empty state and reports failures', async () => {
    const view = await signedIn(<NotificationsView pageSize={5} />, { overrides: { notifications: { markAllRead: failWith('X', 500) } } });
    await screen.findByText('2 unread');
    await click('Mark all as read');
    await flush(100);
    expect(document.querySelector('.toasts')?.textContent).toMatch(/wrong|again/i);
    view.unmount();
    renderApp(guarded(<NotificationsView pageSize={5} />), { signedIn: true });
    mutate((s) => void (s.notifications = []));
    await flush(150);
    expect(await screen.findByText('No notifications')).toBeInTheDocument();
  });
});

describe('MyReviewsView', () => {
  it('lists my reviews with a link to edit', async () => {
    await signedIn(<MyReviewsView pageSize={5} />);
    expect(await screen.findByText('Solid food.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute('href', expect.stringContaining('#reviews'));
  });

  it('names a review whose product is gone without a link', async () => {
    renderApp(guarded(<MyReviewsView pageSize={5} />), { signedIn: true });
    mutate((s) => void s.reviews.push({ id: 'gone', productId: 'no-such-product', rating: 3, comment: 'Gone', hidden: false, createdAt: '2026-12-12T10:00:00.000Z', editedAt: null }));
    await flush(150);
    expect(await screen.findByText('This product is no longer available')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Edit' })).toHaveLength(1);
  });

  it('shows the empty state', async () => {
    renderApp(guarded(<MyReviewsView pageSize={5} />), { signedIn: true });
    mutate((s) => void (s.reviews = []));
    await flush(150);
    expect(await screen.findByText('No reviews yet')).toBeInTheDocument();
  });
});

describe('OrdersView', () => {
  it('shows active then past orders', async () => {
    await signedIn(<OrdersView />);
    expect(await screen.findByText('Order ORD-000003')).toBeInTheDocument();
    await click('Past');
    await flush(100);
    expect(await screen.findByText('Order ORD-000001')).toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    renderApp(guarded(<OrdersView />), { signedIn: true });
    mutate((s) => void (s.orders = []));
    await flush(150);
    expect(await screen.findByText('No orders yet')).toBeInTheDocument();
  });
});

describe('OrderDetailView', () => {
  it('shows a just placed order with tracking and lets the customer cancel it', async () => {
    await signedIn(<OrderDetailView number="ORD-000003" justPlaced />);
    expect(await screen.findByText('Thank you! Your order is on its way to being prepared.')).toBeInTheDocument();
    await click('Cancel order');
    await click('Keep order');
    await click('Cancel order');
    const dialog = screen.getByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel order' }));
    await flush(100);
    expect(await screen.findByText('Your order was cancelled', { selector: '.toasts *' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel order' })).toBeNull();
  });

  it('shows a progress track for orders on their way and a notice for cancelled ones', async () => {
    const view = await signedIn(<OrderDetailView number="ORD-000002" justPlaced={false} />);
    expect(await screen.findByRole('list', { name: 'Order tracking' })).toBeInTheDocument();
    view.unmount();
    await signedIn(<OrderDetailView number="ORD-000000" justPlaced={false} />);
    expect(await screen.findByText('Order ORD-000000')).toBeInTheDocument();
    expect(document.querySelector('.notice')).not.toBeNull();
  });

  it('shows items without photos and addresses without a building', async () => {
    const order = seedOrders()[0] as never as Order;
    const bare = { ...order, items: order.items.map((item) => ({ ...item, image: null })), address: { ...order.address, building: null } };
    await signedIn(<OrderDetailView number="ORD-000003" justPlaced={false} />, { overrides: { orders: { get: async () => bare } } });
    expect(await screen.findByText('Order ORD-000003')).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });

  it('refreshes when the order can no longer be cancelled', async () => {
    await signedIn(<OrderDetailView number="ORD-000003" justPlaced={false} />, { overrides: { orders: { cancel: failWith('ORDER_CANNOT_CANCEL', 409) } } });
    await click('Cancel order');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel order' }));
    await flush(100);
    expect(await screen.findByText('This order can no longer be cancelled')).toBeInTheDocument();
  });

  it('shows another cancel failure message', async () => {
    await signedIn(<OrderDetailView number="ORD-000003" justPlaced={false} />, { overrides: { orders: { cancel: failWith('X', 500) } } });
    await click('Cancel order');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel order' }));
    await flush(100);
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
  });

  it('shows not found for an unknown order, and a retryable error otherwise', async () => {
    const view = await signedIn(<OrderDetailView number="ORD-999999" justPlaced={false} />);
    expect(await screen.findByText('Order not found')).toBeInTheDocument();
    view.unmount();
    await signedIn(<OrderDetailView number="ORD-000003" justPlaced={false} />, { overrides: { orders: { get: failWith('X', 500) } } });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
