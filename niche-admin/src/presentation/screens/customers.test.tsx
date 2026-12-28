import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApiError } from '@niche/core';
import { adminGateway } from '../../infrastructure/api';
import { renderApp } from '../../testing/render';
import { CustomerDetailScreen, CustomersScreen } from './CustomersScreen';

const dialog = () => screen.getByRole('dialog');
const open = async (id: string, locale: 'en' | 'ar' = 'en') => {
  const view = await renderApp(<CustomerDetailScreen id={id} />, { locale });
  await screen.findByRole('heading', { level: 2, name: locale === 'en' ? 'Customer' : 'العميل' });
  return view;
};

describe('CustomersScreen', () => {
  it('lists, filters blocked customers and links to the detail page', async () => {
    await renderApp(<CustomersScreen />);
    expect(await screen.findByRole('link', { name: 'Omar Haddad' })).toHaveAttribute('href', '/en/customers/customer-1');
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'blocked' } });
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2));
    expect(screen.getByText('Sami Aziz')).toBeInTheDocument();
  });

  it('shows empty and error states', async () => {
    const view = await renderApp(<CustomersScreen />, { scenario: 'empty' });
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    view.unmount();
    await renderApp(<CustomersScreen />, { scenario: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('CustomerDetailScreen', () => {
  it('shows the profile, addresses and orders, and saves notes and tags', async () => {
    await open('customer-1');
    expect(screen.getByRole('heading', { level: 1, name: 'Omar Haddad' })).toBeInTheDocument();
    expect(await screen.findByText(/Amman, Jubeiha, Street 10/)).toBeInTheDocument();
    expect(await screen.findAllByRole('link', { name: /^ORD-/ })).not.toHaveLength(0);
    const notes = screen.getByRole('textbox', { name: 'Internal notes' });
    expect(notes).toHaveValue('Prefers evening delivery');
    fireEvent.change(notes, { target: { value: 'x'.repeat(2001) } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0] as HTMLElement);
    expect(await screen.findByText('The text is too long')).toBeInTheDocument();
    fireEvent.change(notes, { target: { value: '' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0] as HTMLElement);
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Tags' }), { target: { value: 'vip, wholesale' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[1] as HTMLElement);
    await waitFor(() => expect(screen.getAllByText('Saved')).toHaveLength(2));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Tags' })).toHaveValue('vip, wholesale'));
  });

  it('blocks with a reason and unblocks again', async () => {
    await open('customer-2');
    fireEvent.click(screen.getByRole('button', { name: 'Block customer' }));
    fireEvent.change(within(dialog()).getByLabelText('Reason'), { target: { value: 'Fake orders' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Block reason')).toBeInTheDocument();
    expect(screen.getByText('Fake orders')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Unblock customer' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByText('Block reason')).toBeNull());
  });

  it('handles a blocked customer without a reason, and missing customers', async () => {
    const view = await open('customer-5');
    expect(screen.getByText('Repeated fake orders')).toBeInTheDocument();
    view.unmount();
    await renderApp(<CustomerDetailScreen id="nobody" />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('shows Arabic labels', async () => {
    await open('customer-1', 'ar');
    expect(screen.getByRole('button', { name: 'حظر العميل' })).toBeInTheDocument();
  });
});

describe('sparse customer data', () => {
  it('copes with missing login, reason, label, addresses and unknown places', async () => {
    const base = await adminGateway.get<Record<string, unknown> & { addresses: Record<string, unknown>[] }>('/customers/customer-5');
    const customer = {
      ...base,
      lastLoginAt: null,
      blockReason: null,
      addresses: [{ ...base.addresses?.[0], id: 'a1', label: null, recipientName: 'Recipient', isDefault: false, cityId: 'gone', areaId: 'gone', street: 'S' }],
    };
    const gateway = {
      ...adminGateway,
      get: async (path: string, query?: Record<string, string>) => (path === '/customers/c' ? customer : adminGateway.get(path, query)),
      list: async (path: string, query?: Record<string, string>) => {
        const page = await adminGateway.list<Record<string, unknown>>(path, query);
        return path === '/customers' ? { ...page, items: page.items.map((row) => ({ ...row, lastLoginAt: null })) } : page;
      },
    } as unknown as typeof adminGateway;
    const view = await renderApp(<CustomerDetailScreen id="c" />, { gateway });
    expect(await screen.findByText('Recipient')).toBeInTheDocument();
    expect(screen.getByText(/gone, gone, S/)).toBeInTheDocument();
    view.unmount();
    await renderApp(<CustomersScreen />, { gateway });
    expect((await screen.findAllByText('–')).length).toBeGreaterThan(0);
  });

  it('shows no addresses and saves an empty tag list', async () => {
    const base = await adminGateway.get<Record<string, unknown>>('/customers/customer-1');
    const gateway = {
      ...adminGateway,
      get: async (path: string, query?: Record<string, string>) => (path === '/customers/customer-1' ? { ...base, addresses: [] } : adminGateway.get(path, query)),
    } as unknown as typeof adminGateway;
    await renderApp(<CustomerDetailScreen id="customer-1" />, { gateway });
    expect(await screen.findByText('No saved addresses.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Tags' }), { target: { value: '' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[1] as HTMLElement);
    expect((await screen.findAllByText('Saved')).length).toBeGreaterThan(0);
  });

  it('shows a save error from the server inside the notes form', async () => {
    const gateway = {
      ...adminGateway,
      send: async () => {
        throw new ApiError('INTERNAL', 'Could not save', 500);
      },
    } as unknown as typeof adminGateway;
    await renderApp(<CustomerDetailScreen id="customer-1" />, { gateway });
    await screen.findByRole('heading', { level: 1, name: 'Omar Haddad' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0] as HTMLElement);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('filters by one of the tags in use', async () => {
    await renderApp(<CustomersScreen />);
    await screen.findByRole('link', { name: 'Omar Haddad' });
    expect(await within(screen.getByLabelText('Tags')).findByRole('option', { name: 'vip' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Tags'), { target: { value: 'vip' } });
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2));
    expect(screen.getByText('Omar Haddad')).toBeInTheDocument();
  });
});
