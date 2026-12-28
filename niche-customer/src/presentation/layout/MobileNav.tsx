'use client';

import { usePathname } from 'next/navigation';
import type { Locale } from '@niche/core';
import { translate } from '@/i18n';
import { CartIcon, GridIcon, HomeIcon, SearchIcon, UserIcon } from '../icons';
import { useAuth, useCart } from '../providers/AppProviders';
import { Badge } from './HeaderActions';
import { AppLink } from '@/presentation/links';

/** Thumb-reach navigation for phones and small tablets; hidden from the laptop breakpoint up by CSS. */
export function MobileNav({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const auth = useAuth();
  const cart = useCart();
  const items = [
    { href: `/${locale}`, label: translate(locale, 'nav.home'), icon: <HomeIcon />, exact: true },
    { href: `/${locale}/products`, label: translate(locale, 'nav.shop'), icon: <GridIcon />, exact: false },
    { href: `/${locale}/search`, label: translate(locale, 'nav.search'), icon: <SearchIcon />, exact: false },
    { href: `/${locale}/cart`, label: translate(locale, 'nav.cart'), icon: <CartIcon />, exact: false, badge: cart.count },
    auth.status === 'authed'
      ? { href: `/${locale}/account`, label: translate(locale, 'nav.account'), icon: <UserIcon />, exact: false }
      : { href: `/${locale}/login`, label: translate(locale, 'nav.login'), icon: <UserIcon />, exact: false },
  ];
  return (
    <nav className="mobile-nav" aria-label={translate(locale, 'nav.mobile')}>
      {items.map((item) => {
        const current = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <AppLink key={item.href} href={item.href} aria-current={current ? 'page' : undefined}>
            <span className="mobile-nav__icon">
              {item.icon}
              <Badge count={item.badge ?? 0} />
            </span>
            <span>{item.label}</span>
          </AppLink>
        );
      })}
    </nav>
  );
}
