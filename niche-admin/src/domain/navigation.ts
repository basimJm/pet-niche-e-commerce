import type { MessageKey } from '@niche/core';

export interface NavItem {
  id: string;
  path: string;
  label: MessageKey;
}

/** Admin sections in sidebar order; each path is built in a later task (see STATUS.md). */
export const NAVIGATION: NavItem[] = [
  { id: 'dashboard', path: '', label: 'admin.nav.dashboard' },
  { id: 'orders', path: '/orders', label: 'admin.nav.orders' },
  { id: 'products', path: '/products', label: 'admin.nav.products' },
  { id: 'categories', path: '/categories', label: 'admin.nav.categories' },
  { id: 'media', path: '/media', label: 'admin.nav.media' },
  { id: 'customers', path: '/customers', label: 'admin.nav.customers' },
  { id: 'suppliers', path: '/suppliers', label: 'admin.nav.suppliers' },
  { id: 'delivery', path: '/delivery-companies', label: 'admin.nav.delivery' },
  { id: 'finance', path: '/finance', label: 'admin.nav.finance' },
  { id: 'locations', path: '/locations', label: 'admin.nav.locations' },
  { id: 'reviews', path: '/reviews', label: 'admin.nav.reviews' },
  { id: 'notifications', path: '/notifications', label: 'admin.nav.notifications' },
  { id: 'banners', path: '/banners', label: 'admin.nav.banners' },
  { id: 'pages', path: '/pages', label: 'admin.nav.pages' },
  { id: 'settings', path: '/settings', label: 'admin.nav.settings' },
  { id: 'system', path: '/system', label: 'admin.nav.system' },
];
