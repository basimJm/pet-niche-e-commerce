'use client';

import type { Locale } from '@niche/core';
import { translate } from '@/i18n';
import { BellIcon, CartIcon, HeartIcon, UserIcon } from '../icons';
import { useCartDrawer } from '../cart/drawer-store';
import { useAuth, useCart, useNotifications } from '../providers/AppProviders';
import { AppLink } from '@/presentation/links';

export function Badge({ count }: { count: number }) {
  return count > 0 ? <span className="icon-link__badge">{count > 99 ? '99+' : count}</span> : null;
}

export function HeaderActions({ locale }: { locale: Locale }) {
  const auth = useAuth();
  const cart = useCart();
  const notifications = useNotifications();
  const drawer = useCartDrawer();
  const signedIn = auth.status === 'authed';
  return (
    <div className="header-actions">
      {signedIn ? (
        <>
          <AppLink className="icon-link" href={`/${locale}/wishlist`} aria-label={translate(locale, 'nav.wishlist')}>
            <HeartIcon />
          </AppLink>
          <AppLink className="icon-link" href={`/${locale}/notifications`} aria-label={translate(locale, 'nav.notifications')}>
            <BellIcon />
            <Badge count={notifications.unread} />
          </AppLink>
        </>
      ) : null}
      <AppLink
        className="icon-link"
        href={`/${locale}/cart`}
        aria-label={translate(locale, 'nav.cart')}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          drawer.show();
        }}
      >
        <CartIcon />
        <Badge count={cart.count} />
      </AppLink>
      {auth.status === 'loading' ? (
        <span className="icon-link icon-link--pending" aria-hidden="true" />
      ) : (
        <AppLink className="icon-link" href={signedIn ? `/${locale}/account` : `/${locale}/login`} aria-label={translate(locale, signedIn ? 'nav.account' : 'nav.login')}>
          <UserIcon />
        </AppLink>
      )}
    </div>
  );
}
