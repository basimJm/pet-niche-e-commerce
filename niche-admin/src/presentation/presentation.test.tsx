import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { defaultBrand } from '@niche/core';
import { NAVIGATION } from '../domain/navigation';
import { messages } from '@/i18n';
import { navigationMock } from '../testing/navigation';
import { renderApp } from '../testing/render';
import { AdminFrame, currentSection } from './AdminShell';
import { LoginForm } from './LoginForm';
import { DashboardScreen } from './screens/DashboardScreen';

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
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigationMock.router.replace).toHaveBeenCalledWith('/en/login'));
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
