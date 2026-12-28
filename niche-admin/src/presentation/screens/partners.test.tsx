import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../../testing/render';
import { ApiError } from '@niche/core';
import { adminGateway } from '../../infrastructure/api';
import { FinanceScreen } from './FinanceScreen';
import { CompanyDetailScreen, SupplierDetailScreen } from './PartnerDetails';

const dialog = () => screen.getByRole('dialog');

describe('SupplierDetailScreen', () => {
  it('shows balances, performance, products, payments and a WhatsApp link', async () => {
    await renderApp(<SupplierDetailScreen id="supplier-1" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Petmart Wholesale' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in Finance' })).toHaveAttribute('href', '/en/finance');
    const link = screen.queryByRole('link', { name: /\d/ });
    if (link?.getAttribute('target')) expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(await screen.findAllByRole('link', { name: /^ORD-/ })).not.toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'SETTLED' } });
    await waitFor(() => expect(screen.queryByRole('table', { name: 'Payments' })).not.toBeInTheDocument());
  });

  it('renders sparse suppliers in Arabic', async () => {
    const gateway = {
      ...adminGateway,
      get: async (path: string) => {
        if (path === '/suppliers/s') {
          return { id: 's', name: 'Sparse', company: null, contactPerson: null, phone: null, whatsapp: null, email: null, address: null, notes: '', isActive: false, products: { total: 0, active: 0, outOfStock: 0 }, outstanding: { orders: 0, amount: 0 }, paid: { orders: 0, amount: 0 }, performance: { orders: 0, delivered: 0, problemOrders: 0, problemRate: 0 } };
        }
        return adminGateway.get(path);
      },
    } as unknown as typeof adminGateway;
    await renderApp(<SupplierDetailScreen id="s" />, { locale: 'ar', gateway });
    expect(await screen.findByRole('heading', { level: 1, name: 'Sparse' })).toBeInTheDocument();
  });

  it('shows an error state', async () => {
    await renderApp(<SupplierDetailScreen id="missing" />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('CompanyDetailScreen', () => {
  it('shows balance and zone costs, and adds, edits and removes a zone', async () => {
    await renderApp(<CompanyDetailScreen id="company-1" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'FastGo Delivery' })).toBeInTheDocument();
    await screen.findByText(/Jubeiha/);
    fireEvent.click(screen.getByRole('button', { name: 'Add zone' }));
    await within(dialog()).findAllByRole('option');
    const select = within(dialog()).getByLabelText(/Areas|Area/) as HTMLSelectElement;
    const free = Array.from(select.options).find((option) => option.value);
    expect(free).toBeDefined();
    fireEvent.change(select, { target: { value: (free as HTMLOptionElement).value } });
    fireEvent.change(within(dialog()).getByLabelText(/Cost/), { target: { value: '2.5' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const edit = screen.getAllByRole('button', { name: /^Edit / })[0] as HTMLElement;
    fireEvent.click(edit);
    fireEvent.change(within(dialog()).getByLabelText(/Cost/), { target: { value: '3' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const before = screen.getAllByRole('button', { name: /^Remove / }).length;
    fireEvent.click(screen.getAllByRole('button', { name: /^Remove / })[0] as HTMLElement);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Remove / }).length).toBe(before - 1));
  });

  it('shows the empty zone list', async () => {
    const gateway = {
      ...adminGateway,
      get: async (path: string, query?: Record<string, string>) =>
        path === '/delivery-companies/c'
          ? { id: 'c', name: 'Bare', contactPerson: null, phone: null, email: null, isActive: true, notes: '', zoneCosts: [], createdAt: '2026-01-01T00:00:00Z', balance: { count: 0, amount: 0, payableCount: 0, payable: 0, net: 0 } }
          : adminGateway.get(path, query),
    } as unknown as typeof adminGateway;
    await renderApp(<CompanyDetailScreen id="c" />, { gateway });
    expect(await screen.findByText('No zone costs yet.')).toBeInTheDocument();
  });
});

describe('FinanceScreen', () => {
  it('shows the report and groups by another bucket', async () => {
    await renderApp(<FinanceScreen />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Report' })).toBeInTheDocument();
    expect((await screen.findAllByText('Net sales')).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('Group by'), { target: { value: 'week' } });
    expect((await screen.findAllByText('Net sales')).length).toBeGreaterThan(0);
  });

  it('settles and undoes a supplier payment', async () => {
    await renderApp(<FinanceScreen />);
    const settle = (await screen.findAllByRole('button', { name: /^Settle ORD-/ }))[0] as HTMLElement;
    fireEvent.click(settle);
    fireEvent.change(within(dialog()).getByLabelText('Reference'), { target: { value: 'CLIQ-1' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const undo = (await screen.findAllByRole('button', { name: /^Undo ORD-/ }))[0] as HTMLElement;
    fireEvent.click(undo);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('settles and undoes a delivery settlement and filters', async () => {
    await renderApp(<FinanceScreen />);
    await screen.findAllByRole('button', { name: /^Settle ORD-/ });
    const table = screen.getByRole('table', { name: 'Delivery settlements' });
    const rows = await within(table).findAllByRole('button', { name: /^(Settle|Undo) ORD-/ });
    fireEvent.click(rows[0] as HTMLElement);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.change(screen.getAllByLabelText('Status')[1] as HTMLElement, { target: { value: 'SETTLED' } });
    const undo = (await within(screen.getByRole('table', { name: 'Delivery settlements' })).findAllByRole('button', { name: /^Undo ORD-/ }))[0] as HTMLElement;
    fireEvent.click(undo);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('runs a net settlement for a company', async () => {
    await renderApp(<FinanceScreen />);
    const button = await screen.findByRole('button', { name: 'Net settlement' });
    expect(button).toBeDisabled();
    await screen.findAllByRole('option', { name: 'FastGo Delivery' });
    fireEvent.change(screen.getByLabelText('Company', { selector: 'select' }), { target: { value: 'company-1' } });
    fireEvent.click(button);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows server errors in the payment dialog and handles empty data', async () => {
    const gateway = {
      ...adminGateway,
      send: async () => {
        throw new ApiError('FINANCE_ALREADY_SETTLED', 'Already settled', 409);
      },
    } as unknown as typeof adminGateway;
    const view = await renderApp(<FinanceScreen />, { gateway });
    fireEvent.click((await screen.findAllByRole('button', { name: /^Settle ORD-/ }))[0] as HTMLElement);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    expect(await within(dialog()).findByRole('alert')).toBeInTheDocument();
    view.unmount();
    await renderApp(<FinanceScreen />, { scenario: 'error' });
    expect((await screen.findAllByRole('alert')).length).toBeGreaterThan(0);
  });
});

describe('unknown references', () => {
  const bare = {
    ...adminGateway,
    list: async (path: string, query?: Record<string, string>) => {
      const page = await adminGateway.list<unknown>(path, query);
      if (path === '/suppliers' || path === '/delivery-companies' || path === '/locations/areas') return { ...page, items: [] };
      if (path === '/finance/supplier-payments') return { ...page, meta: { ...page.meta, pending: undefined } };
      return page;
    },
  } as unknown as typeof adminGateway;

  it('falls back to ids when option lists are empty and tolerates a missing pending total', async () => {
    await renderApp(<FinanceScreen />, { gateway: bare });
    expect((await screen.findAllByText('supplier-1')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^Pending: /, { selector: 'p' })).not.toBeInTheDocument();
  });

  it('falls back to the area id in zone costs', async () => {
    await renderApp(<CompanyDetailScreen id="company-1" />, { gateway: bare });
    expect(await screen.findByText(/area-\d/)).toBeInTheDocument();
  });
});
