import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { defaultBrand } from '@niche/core';
import { NAVIGATION } from '../domain/navigation';
import { messages } from '@niche/core';
import { AdminShell } from './AdminShell';
import { LoginForm } from './LoginForm';

describe('AdminShell', () => {
  it('lists every section, marks the current one and links to the other language', () => {
    render(<AdminShell locale="en" brand={defaultBrand} current="orders">child</AdminShell>);
    expect(screen.getAllByRole('listitem')).toHaveLength(NAVIGATION.length);
    expect(screen.getByRole('link', { name: 'Orders' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/en/orders');
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'العربية' })).toHaveAttribute('href', '/ar');
    expect(screen.getByRole('main')).toHaveTextContent('child');
  });

  it('renders in Arabic', () => {
    render(<AdminShell locale="ar" brand={defaultBrand} current="dashboard">x</AdminShell>);
    expect(screen.getByRole('link', { name: 'الطلبات' })).toHaveAttribute('href', '/ar/orders');
    expect(screen.getByRole('link', { name: 'English' })).toHaveAttribute('href', '/en');
  });
});

describe('navigation', () => {
  it('has unique ids and a translation in both languages for every item', () => {
    expect(new Set(NAVIGATION.map((n) => n.id)).size).toBe(NAVIGATION.length);
    for (const item of NAVIGATION) {
      const id = item.label.split('.').pop() as keyof typeof messages.en.admin.nav;
      expect(messages.en.admin.nav[id]).toBeTruthy();
      expect(messages.ar.admin.nav[id]).toBeTruthy();
    }
  });
});

describe('LoginForm', () => {
  it('has labelled email and password fields and a submit button', () => {
    render(<LoginForm locale="en" />);
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByRole('button', { name: 'Sign in' })).toHaveAttribute('type', 'submit');
  });
});
