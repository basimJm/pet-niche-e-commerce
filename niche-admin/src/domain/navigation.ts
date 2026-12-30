import type { MessageKey } from '@/i18n';

/** Icon names come from @niche/ui; kept as plain strings so the domain does not depend on the UI package. */
export type NavIcon = 'home' | 'bag' | 'tag' | 'package' | 'star' | 'users' | 'truck' | 'chart' | 'settings' | 'bell' | 'globe' | 'shield' | 'edit';

export interface NavItem {
  id: string;
  path: string;
  label: MessageKey;
  icon: NavIcon;
  group: 'overview' | 'catalog' | 'partners' | 'money' | 'content' | 'system';
}

export const NAV_GROUPS = ['overview', 'catalog', 'partners', 'money', 'content', 'system'] as const;

/** Admin sections in sidebar order, grouped. */
export const NAVIGATION: NavItem[] = [
  { id: 'dashboard', path: '', label: 'admin.nav.dashboard', icon: 'home', group: 'overview' },
  { id: 'orders', path: '/orders', label: 'admin.nav.orders', icon: 'bag', group: 'overview' },
  { id: 'customers', path: '/customers', label: 'admin.nav.customers', icon: 'users', group: 'overview' },
  { id: 'products', path: '/products', label: 'admin.nav.products', icon: 'package', group: 'catalog' },
  { id: 'categories', path: '/categories', label: 'admin.nav.categories', icon: 'tag', group: 'catalog' },
  { id: 'media', path: '/media', label: 'admin.nav.media', icon: 'edit', group: 'catalog' },
  { id: 'reviews', path: '/reviews', label: 'admin.nav.reviews', icon: 'star', group: 'catalog' },
  { id: 'suppliers', path: '/suppliers', label: 'admin.nav.suppliers', icon: 'package', group: 'partners' },
  { id: 'delivery', path: '/delivery-companies', label: 'admin.nav.delivery', icon: 'truck', group: 'partners' },
  { id: 'finance', path: '/finance', label: 'admin.nav.finance', icon: 'chart', group: 'money' },
  { id: 'notifications', path: '/notifications', label: 'admin.nav.notifications', icon: 'bell', group: 'content' },
  { id: 'banners', path: '/banners', label: 'admin.nav.banners', icon: 'globe', group: 'content' },
  { id: 'pages', path: '/pages', label: 'admin.nav.pages', icon: 'edit', group: 'content' },
  { id: 'locations', path: '/locations', label: 'admin.nav.locations', icon: 'globe', group: 'system' },
  { id: 'settings', path: '/settings', label: 'admin.nav.settings', icon: 'settings', group: 'system' },
  { id: 'system', path: '/system', label: 'admin.nav.system', icon: 'shield', group: 'system' },
];
