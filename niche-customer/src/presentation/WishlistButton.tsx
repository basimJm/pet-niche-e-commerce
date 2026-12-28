'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { translate } from '@/i18n';
import { errorMessage } from '../application/errors';
import { HeartIcon } from './icons';
import { useAuth, useLocale, useToast, useWishlist } from './providers/AppProviders';

/** Heart toggle over a product. Guests are sent to sign in and come back to the same page. */
export function WishlistButton({ productId }: { productId: string }) {
  const locale = useLocale();
  const auth = useAuth();
  const wishlist = useWishlist();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const saved = wishlist.has(productId);

  const toggle = async () => {
    if (auth.status !== 'authed') {
      router.push(`/${locale}/login?next=${encodeURIComponent(pathname + window.location.search)}`);
      return;
    }
    setBusy(true);
    try {
      const now = await wishlist.toggle(productId);
      toast(translate(locale, now ? 'product.saved' : 'product.unsaved'));
    } catch (error) {
      toast(errorMessage(locale, error), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" className="heart" aria-pressed={saved} aria-label={translate(locale, saved ? 'product.unsave' : 'product.save')} disabled={busy} onClick={toggle}>
      <HeartIcon />
    </button>
  );
}
