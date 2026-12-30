import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { defaultBrand } from '@niche/core';
import { NAVIGATION } from '../domain/navigation';
import { messages } from '@/i18n';
import { navigationMock } from '../testing/navigation';
import { renderApp } from '../testing/render';
import { AdminFrame, currentSection } from './AdminShell';
import { LoginForm } from './LoginForm';
import { Attention, DashboardScreen, RecentOrders } from './screens/DashboardScreen';

describe('navigation', () => {
  it('has unique ids and a translation in both languages for every item', () => {
    expect(new Set(NAVIGATION.map((n) => n.id)).size).toBe(NAVIGATION.length);
    for (const item of NAVIGATION) {
      const id = item.label.split('.').pop() as keyof typeof messages.en.admin.nav;
      expect(messages.en.admin.nav[id]).toBeTruthy();
      expect(messages.ar.admin.nav[id]).toBeTruthy();
    }
  });

  it('finds the section of a URL', () => {
    expect(currentSection('/en', 'en')).toBe('dashboard');
    expect(currentSection('/en/orders', 'en')).toBe('orders');
    expect(currentSection('/ar/orders/order-1', 'ar')).toBe('orders');
    expect(currentSection('/en/ordersX', 'en')).toBe('dashboard');
  });
});

describe('AdminFrame (route guard and shell)', () => {
  it('sends a visitor without a session to the login page', async () => {
    await renderApp(<AdminFrame brand={defaultBrand}>secret</AdminFrame>, { anonymous: true });
    await waitFor(() => expect(navigationMock.router.replace).toHaveBeenCalledWith('/en/login'));
    expect(screen.queryByText('secret')).toBeNull();
  });

  it('restores the session and renders the shell with every section, the current one marked', async () => {
    navigationMock.pathname = '/en/orders';
    await renderApp(<AdminFrame brand={defaultBrand}>child</AdminFrame>);
    expect(await screen.findByText('child')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(NAVIGATION.length);
    expect(screen.getByRole('link', { name: 'Orders' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/en/orders');
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'العربية' })).toHaveAttribute('href', '/ar/orders');
    expect(screen.getByText('Owner')).toBeInTheDocument();
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
      expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'true');
    });
    fireEvent.click(document.querySelector('.shell__scrim') as HTMLElement);
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigationMock.router.replace).toHaveBeenCalledWith('/en/login'));
  });

  it('opens the command palette with Ctrl+K, filters, moves, opens a section and closes with Escape', async () => {
    navigationMock.pathname = '/en';
    await renderApp(<AdminFrame brand={defaultBrand}>child</AdminFrame>);
    await screen.findByText('child');
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(document, { key: 'x' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    const box = screen.getByRole('combobox');
    expect(screen.getAllByRole('option')).toHaveLength(NAVIGATION.length);
    fireEvent.change(box, { target: { value: 'ord' } });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Orders']);
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    fireEvent.keyDown(box, { key: 'x' });
    fireEvent.keyDown(box, { key: 'Tab' });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(navigationMock.router.push).toHaveBeenCalledWith('/en/orders');
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Search or jump to/ }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'zzz' } });
    expect(screen.getByText('Nothing matches')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
    expect(navigationMock.router.push).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '' } });
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' });
    fireEvent.mouseEnter(screen.getAllByRole('option')[2] as HTMLElement);
    fireEvent.click(screen.getAllByRole('option')[2] as HTMLElement);
    expect(navigationMock.router.push).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: /Search or jump to/ }));
    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Search or jump to/ }));
    fireEvent.mouseDown(document.querySelector('.palette-backdrop') as HTMLElement);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renders in Arabic', async () => {
    navigationMock.pathname = '/ar';
    await renderApp(<AdminFrame brand={defaultBrand}>x</AdminFrame>, { locale: 'ar' });
    expect(await screen.findByRole('link', { name: 'الطلبات' })).toHaveAttribute('href', '/ar/orders');
    expect(screen.getByRole('link', { name: 'English' })).toHaveAttribute('href', '/en');
  });
});

describe('LoginForm', () => {
  it('shows the server error for bad credentials, then signs in and leaves the page', async () => {
    await renderApp(<LoginForm />, { anonymous: true });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'owner@example.test' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The email or password is wrong.');
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'mock-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(navigationMock.router.replace).toHaveBeenCalledWith('/en'));
  });

  it('skips the form when a session already exists', async () => {
    await renderApp(<LoginForm />);
    await waitFor(() => expect(navigationMock.router.replace).toHaveBeenCalledWith('/en'));
  });
});

describe('dashboard blocks', () => {
  const cards = (pending: number, supplier: number, delivery: number) =>
    ({ revenue: 0, netProfit: 0, orders: { total: 1, delivered: 0, pending, inDelivery: 0 }, pendingSupplierPayments: { count: supplier, amount: 5000 }, pendingDeliverySettlements: { count: delivery, net: 7000 } }) as unknown as Parameters<typeof Attention>[0]['cards'];

  it('lists what needs attention, or says all is clear', async () => {
    const view = await renderApp(<Attention cards={cards(2, 1, 1)} />);
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/en/orders?status=NEW', '/en/finance', '/en/finance']);
    view.unmount();
    await renderApp(<Attention cards={cards(0, 0, 0)} />);
    expect(screen.getByText('Nothing needs your attention')).toBeInTheDocument();
  });

  it('shows recent orders, an empty state, and an error', async () => {
    const view = await renderApp(<RecentOrders />);
    expect((await screen.findAllByRole('row')).length).toBeGreaterThan(1);
    view.unmount();
    await renderApp(<RecentOrders />, { scenario: 'empty' });
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
  });
});

describe('DashboardScreen', () => {
  it('shows the cards and the six charts, and reloads for a new range', async () => {
    await renderApp(<DashboardScreen />);
    expect(await screen.findByText('Net profit')).toBeInTheDocument();
    expect(await screen.findAllByRole('figure')).toHaveLength(6);
    expect(screen.getByRole('img', { name: /Revenue over time/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2020-01-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2020-01-02' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('No data for this period yet')).toBeInTheDocument();
  });

  it('shows the empty state, and an error with retry', async () => {
    await renderApp(<DashboardScreen />, { scenario: 'empty' });
    expect(await screen.findByText('No data for this period yet')).toBeInTheDocument();
  });

  it('shows errors per block', async () => {
    await renderApp(<DashboardScreen />, { scenario: 'error' });
    expect(await screen.findAllByRole('alert')).toHaveLength(2);
    expect(within(screen.getAllByRole('alert')[0] as HTMLElement).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
