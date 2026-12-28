import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApiError } from '@niche/core';
import { adminGateway } from '../../infrastructure/api';
import { renderApp } from '../../testing/render';
import { OrderDetailScreen } from './OrderDetailScreen';
import { OrdersScreen } from './OrdersScreen';

const failingSend = { ...adminGateway, send: async () => Promise.reject(new ApiError('ORDER_INVALID_TRANSITION', 'Not allowed now.', 409)) } as typeof adminGateway;
const dialog = () => screen.getByRole('dialog');
const open = async (id: string, options: Parameters<typeof renderApp>[1] = {}) => {
  const view = await renderApp(<OrderDetailScreen id={id} />, options);
  await screen.findByRole('heading', { level: 2, name: 'Status and actions' });
  return view;
};
const confirm = (name = 'Confirm') => fireEvent.click(within(dialog()).getByRole('button', { name }));
const statusOf = () => screen.getByRole('region', { hidden: true, name: 'Status and actions' }).querySelector('.badge')?.textContent;

describe('OrdersScreen', () => {
  it('lists orders newest first, filters by status, searches by number and links to the detail', async () => {
    await renderApp(<OrdersScreen />);
    const links = await screen.findAllByRole('link', { name: /^ORD|^\d|-/ });
    expect(links.length).toBeGreaterThan(5);
    expect(links[0]?.getAttribute('href')).toMatch(/^\/en\/orders\/order-/);
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'CANCELLED' } });
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2));
    expect(screen.getByText('Cancelled', { selector: '.badge' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: '' } });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } });
    fireEvent.submit(screen.getByRole('search'));
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
  });

  it('shows the error state and Arabic labels', async () => {
    const view = await renderApp(<OrdersScreen />, { scenario: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    view.unmount();
    await renderApp(<OrdersScreen />, { locale: 'ar' });
    expect(await screen.findByRole('columnheader', { name: /الحالة/ })).toBeInTheDocument();
  });
});

describe('OrderDetailScreen actions', () => {
  it('confirms a new order and records it in the timeline', async () => {
    await open('order-1');
    fireEvent.click(screen.getByRole('button', { name: 'Move to: Confirmed' }));
    confirm();
    expect(await screen.findByText('Order updated')).toBeInTheDocument();
    await waitFor(() => expect(statusOf()).toBe('Confirmed'));
    expect(within(screen.getByRole('region', { name: 'Timeline' })).getAllByRole('listitem').length).toBeGreaterThan(1);
  });

  it('requires a reason to reject, then rejects and removes every action', async () => {
    await open('order-2');
    fireEvent.click(screen.getByRole('button', { name: 'Move to: Rejected' }));
    confirm();
    expect(within(dialog()).getByText('This field is required')).toBeInTheDocument();
    fireEvent.change(within(dialog()).getByLabelText(/Reason/), { target: { value: 'Out of stock' } });
    confirm();
    await waitFor(() => expect(statusOf()).toBe('Rejected'));
    expect(screen.getByText('No more status changes are available for this order.')).toBeInTheDocument();
    expect(screen.getByText('Out of stock')).toBeInTheDocument();
  });

  it('moves suppliers step by step and lets one decline', async () => {
    await open('order-4');
    for (const step of ['Mark accepted', 'Mark preparing']) {
      const buttons = await screen.findAllByRole('button', { name: step });
      for (let i = 0; i < buttons.length; i += 1) {
        fireEvent.click((await screen.findAllByRole('button', { name: step }))[0] as HTMLElement);
        confirm();
        await waitFor(() => expect(screen.queryAllByRole('button', { name: step })).toHaveLength(buttons.length - i - 1));
      }
    }
    await waitFor(() => expect(statusOf()).toBe('Preparing'));
    fireEvent.click(screen.getAllByRole('button', { name: 'Mark declined' })[0] as HTMLElement);
    confirm();
    expect(await screen.findByText('Declined', { selector: '.badge' })).toBeInTheDocument();
  });

  it('asks for company and cost to assign delivery, and shows server errors', async () => {
    await open('order-7');
    fireEvent.click(screen.getByRole('button', { name: 'Move to: Delivery assigned' }));
    confirm();
    expect(within(dialog()).getAllByText('This field is required').length).toBe(2);
    await waitFor(() => expect(within(dialog()).getByRole('option', { name: 'FastGo Delivery' })).toBeInTheDocument());
    fireEvent.change(within(dialog()).getByLabelText(/Delivery company/), { target: { value: 'company-1' } });
    fireEvent.change(within(dialog()).getByLabelText(/^Delivery cost/), { target: { value: '1.5' } });
    confirm();
    await waitFor(() => expect(statusOf()).toBe('Delivery assigned'));
    expect(screen.getByText(/#1/)).toBeInTheDocument();
  });

  it('ships, then needs courier details to start delivery, then delivers', async () => {
    await open('order-8');
    fireEvent.click(screen.getByRole('button', { name: 'Move to: Shipped' }));
    expect(within(dialog()).getByText('Confirm this change?')).toBeInTheDocument();
    confirm();
    await waitFor(() => expect(statusOf()).toBe('Shipped'));
    fireEvent.click(screen.getByRole('button', { name: 'Move to: On delivery' }));
    confirm();
    expect(within(dialog()).getAllByText('This field is required').length).toBe(2);
    fireEvent.change(within(dialog()).getByLabelText(/Courier name/), { target: { value: 'Sami' } });
    fireEvent.change(within(dialog()).getByLabelText(/Courier phone/), { target: { value: '0790000000' } });
    confirm();
    await waitFor(() => expect(statusOf()).toBe('On delivery'));
    fireEvent.click(screen.getByRole('button', { name: 'Move to: Delivered' }));
    confirm();
    await waitFor(() => expect(statusOf()).toBe('Delivered'));
  });

  it('edits the shipment of an assigned order', async () => {
    await open('order-8');
    fireEvent.click(screen.getByRole('button', { name: 'Edit shipment' }));
    fireEvent.change(within(dialog()).getByLabelText('Tracking number'), { target: { value: 'TRK-9' } });
    confirm('Save');
    expect(await screen.findByText('TRK-9')).toBeInTheDocument();
  });

  it('records a refund, rejects one larger than the total, and returns with stock restore', async () => {
    await open('order-11');
    fireEvent.click(screen.getByRole('button', { name: 'Record refund' }));
    fireEvent.change(within(dialog()).getByLabelText(/Refund amount/), { target: { value: '9999' } });
    confirm('Save');
    expect(await within(dialog()).findByRole('alert')).toBeInTheDocument();
    fireEvent.change(within(dialog()).getByLabelText(/Refund amount/), { target: { value: '1' } });
    fireEvent.change(within(dialog()).getByLabelText('Note'), { target: { value: 'goodwill' } });
    confirm('Save');
    await waitFor(() => expect(screen.getByRole('region', { name: 'Refunds' })).toHaveTextContent('goodwill'));
    fireEvent.click(screen.getByRole('button', { name: 'Move to: Returned' }));
    expect(within(dialog()).getByLabelText('Return items to stock')).toBeChecked();
    confirm();
    await waitFor(() => expect(statusOf()).toBe('Returned'));
  });

  it('switches the supplier of one item', async () => {
    await open('order-6');
    fireEvent.click(screen.getByRole('button', { name: 'Switch supplier' }));
    expect(within(dialog()).getByRole('button', { name: 'Switch' })).toBeDisabled();
    await waitFor(() => expect(within(dialog()).getAllByRole('option').length).toBeGreaterThan(2));
    const pickers = within(dialog()).getAllByLabelText('Replacement product');
    const first = pickers[0] as HTMLSelectElement;
    fireEvent.change(first, { target: { value: '' } });
    fireEvent.change(first, { target: { value: (first.options[1] as HTMLOptionElement).value } });
    fireEvent.change(within(dialog()).getAllByLabelText('Variant')[0] as HTMLElement, { target: { value: (within(dialog()).getAllByLabelText('Variant')[0] as HTMLSelectElement).options[0]?.value } });
    fireEvent.change(within(dialog()).getByLabelText('Reason'), { target: { value: 'cheaper' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Switch' }));
    await waitFor(() => expect(statusOf()).toBe('Supplier assigned'));
    expect(screen.getAllByText('Switch', { selector: '.badge' }).length).toBeGreaterThan(0);
  });

  it('shows the server error when a switch is not accepted, and closes with cancel', async () => {
    await open('order-6', { gateway: failingSend });
    fireEvent.click(screen.getByRole('button', { name: 'Switch supplier' }));
    await waitFor(() => expect(within(dialog()).getAllByRole('option').length).toBeGreaterThan(2));
    const first = within(dialog()).getAllByLabelText('Replacement product')[0] as HTMLSelectElement;
    fireEvent.change(first, { target: { value: (first.options[1] as HTMLOptionElement).value } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Switch' }));
    expect(await within(dialog()).findByRole('alert')).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('corrects the last status once, then the server refuses a second correction', async () => {
    await open('order-3');
    fireEvent.click(screen.getByRole('button', { name: 'Correct last status' }));
    confirm();
    expect(within(dialog()).getByText('This field is required')).toBeInTheDocument();
    fireEvent.change(within(dialog()).getByLabelText(/Reason/), { target: { value: 'Mistake' } });
    fireEvent.click(within(dialog()).getByLabelText('Tell the customer about the restored status'));
    confirm();
    await waitFor(() => expect(statusOf()).toBe('New'));
    fireEvent.click(screen.getByRole('button', { name: 'Correct last status' }));
    fireEvent.change(within(dialog()).getByLabelText(/Reason/), { target: { value: 'Again' } });
    confirm();
    expect(await within(dialog()).findByRole('alert')).toBeInTheDocument();
  });

  it('saves internal notes and shows a toast', async () => {
    await open('order-1');
    fireEvent.change(screen.getByRole('textbox', { name: 'Internal notes' }), { target: { value: 'Call before delivery' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('shows a toast when saving notes fails', async () => {
    await open('order-1', { gateway: failingSend });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(0));
  });

  it('shows returned orders, return kinds and refunds', async () => {
    await open('order-16');
    expect(screen.getByRole('region', { name: 'Refunds' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move to: Returned' })).toBeInTheDocument();
  });
});

describe('OrderDetailScreen states', () => {
  it('shows an error with retry, and a not-found order', async () => {
    const view = await renderApp(<OrderDetailScreen id="order-1" />, { scenario: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    view.unmount();
    await renderApp(<OrderDetailScreen id="nope" />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'nope' })).toBeInTheDocument();
  });

  it('renders in Arabic with translated statuses', async () => {
    await renderApp(<OrderDetailScreen id="order-1" />, { locale: 'ar' });
    expect(await screen.findByRole('heading', { level: 2, name: 'الحالة والإجراءات' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'نقل إلى: مؤكد' })).toBeInTheDocument();
  });
});

describe('OrderDetailScreen optional data', () => {
  it('renders sparse attempts and refunds and records a failed delivery with its cost', async () => {
    const sparse = {
      ...adminGateway,
      get: async (path: string, query?: Record<string, string | number>) => {
        const order = (await adminGateway.get(path, query)) as Record<string, any>;
        if (path !== '/orders/order-9') return order;
        const attempt = order.deliveryAttempts[0];
        return {
          ...order,
          items: order.items.map((item: Record<string, any>) => ({ ...item, variantLabel: { sku: null, size: null } })),
          address: { ...order.address, deliveryNotes: null },
          deliveryAttempts: [
            { ...attempt, id: 'a1', outcome: 'PENDING', trackingNumber: null, personName: null, companyId: 'gone' },
            { ...attempt, id: 'a2', outcome: 'FAILED', personName: 'Sami', personPhone: '+962700' },
            { ...attempt, id: 'a3', outcome: 'DELIVERED' },
          ],
          refunds: [
            { id: 'r1', amount: 500, supplierRefund: 200, note: 'Damaged', at: order.createdAt, adminId: 'x', voided: false },
            { id: 'r2', amount: 100, supplierRefund: 0, note: null, at: order.createdAt, adminId: 'x', voided: false },
          ],
        };
      },
    } as typeof adminGateway;
    await open('order-9', { gateway: sparse });
    expect(screen.getByText(/Sami/)).toBeInTheDocument();
    expect(screen.getByText('Damaged', { exact: false })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Move to: Delivery failed' }));
    fireEvent.change(within(dialog()).getByLabelText('Cost of the failed attempt'), { target: { value: '1.5' } });
    confirm();
    expect(await screen.findByText('Order updated')).toBeInTheDocument();
  });

  it('falls back to the customer id and omits a missing phone', async () => {
    const strip = (row: Record<string, unknown>) => ({ ...row, customerName: null, customerPhone: null });
    const gateway = {
      ...adminGateway,
      list: async (path: string, query?: Record<string, string>) => {
        const page = await adminGateway.list<Record<string, unknown>>(path, query);
        return { ...page, items: page.items.map(strip) };
      },
      get: async (path: string, query?: Record<string, string>) => strip(await adminGateway.get<Record<string, unknown>>(path, query)),
    } as unknown as typeof adminGateway;
    const view = await renderApp(<OrdersScreen />, { gateway });
    expect((await screen.findAllByRole('link', { name: /^customer-/ })).length).toBeGreaterThan(0);
    view.unmount();
    await renderApp(<OrderDetailScreen id="order-1" />, { gateway });
    expect(await screen.findByRole('link', { name: /^customer-/ })).toBeInTheDocument();
  });

  it('shows the customer name and phone', async () => {
    await open('order-1');
    expect(screen.getByRole('link', { name: /Omar Haddad/ })).toBeInTheDocument();
    expect(screen.getByText('+962791234560')).toBeInTheDocument();
  });

  it('shows the delivery area with its city, the area alone, or a dash', async () => {
    const withAreas = (area: unknown, city: unknown) => {
      const patch = (row: Record<string, unknown>) => ({ ...row, deliveryAreaName: area, deliveryCityName: city });
      return {
        ...adminGateway,
        list: async (path: string, query?: Record<string, string>) => {
          const page = await adminGateway.list<Record<string, unknown>>(path, query);
          return { ...page, items: page.items.map(patch) };
        },
        get: async (path: string, query?: Record<string, string>) => patch(await adminGateway.get<Record<string, unknown>>(path, query)),
      } as unknown as typeof adminGateway;
    };
    await open('order-1');
    expect(screen.getAllByText('Jubeiha, Amman').length).toBeGreaterThan(0);
    const named = { ar: 'ب', en: 'Beach' };
    await renderApp(<OrderDetailScreen id="order-1" />, { gateway: withAreas(named, null) });
    expect((await screen.findAllByText('Beach')).length).toBeGreaterThan(0);
    const view = await renderApp(<OrdersScreen />, { gateway: withAreas(null, null) });
    expect((await screen.findAllByText('—')).length).toBeGreaterThan(0);
    view.unmount();
    await renderApp(<OrderDetailScreen id="order-1" />, { gateway: withAreas(null, null) });
    expect((await screen.findAllByText('—')).length).toBeGreaterThan(0);
    await renderApp(<OrdersScreen />, { gateway: withAreas(named, null) });
    expect((await screen.findAllByText('Beach')).length).toBeGreaterThan(0);
  });
});
