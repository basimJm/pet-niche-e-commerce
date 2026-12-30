'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { Drawer, Icon, QuantityStepper, StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { imageUrl } from '../../domain/media';
import { variantLabel } from '../../domain/product';
import { useAuth, useCart, useLocale, useToast } from '../providers/AppProviders';
import { errorMessage } from '../../application/errors';
import { money, productPath } from '../view-models';
import { AppLink, ButtonLink } from '@/presentation/links';
import { useCartDrawer } from './drawer-store';

/** Mini cart that slides in from the inline end. It shows the server's cart, so every change is reflected at once. */
export function CartDrawer() {
  const locale = useLocale();
  const { open, hide } = useCartDrawer();
  const { cart, busy, setQuantity, remove } = useCart();
  const auth = useAuth();
  const toast = useToast();
  const pathname = usePathname();
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);

  useEffect(hide, [pathname, hide]);

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
    } catch (error) {
      toast(errorMessage(locale, error), 'error');
    }
  };

  const lines = cart?.items ?? [];

  return (
    <Drawer open={open} onClose={hide} title={t('cart.drawerTitle')} closeLabel={t('chrome.close')}>
      {lines.length === 0 ? (
        <StateMessage
          kind="empty"
          title={t('cart.drawerEmpty')}
          text={t('cart.emptyText')}
          action={
            auth.status === 'authed' ? (
              <ButtonLink variant="primary" href={`/${locale}/products`}>
                {t('cart.continue')}
              </ButtonLink>
            ) : (
              <ButtonLink variant="primary" href={`/${locale}/login`}>
                {t('nav.login')}
              </ButtonLink>
            )
          }
        />
      ) : (
        <div className="mini-cart" aria-busy={busy}>
          <ul className="mini-cart__lines">
            {lines.map((line) => {
              const src = imageUrl(line.variant.image ?? line.product.image, 'thumb');
              const label = variantLabel({ ...line.variant, inStock: true, images: [] }, locale);
              const name = line.product.name[locale];
              return (
                <li key={line.variantId} className="mini-cart__line">
                  <span className="mini-cart__img">{src ? <img src={src} alt="" loading="lazy" /> : null}</span>
                  <div className="mini-cart__info">
                    <AppLink href={productPath(locale, line.product.slug)}>{name}</AppLink>
                    {label ? <p className="ui-muted">{label}</p> : null}
                    <div className="mini-cart__row">
                      <QuantityStepper
                        value={line.quantity}
                        max={line.maxQuantity}
                        decreaseLabel={t('cart.decrease')}
                        increaseLabel={t('cart.increase')}
                        onChange={(next) => run(() => setQuantity(line.variantId, next))}
                      />
                      <strong>{money(line.lineTotal, locale)}</strong>
                    </div>
                  </div>
                  <button type="button" className="mini-cart__remove" aria-label={`${t('cart.remove')}: ${name}`} disabled={busy} onClick={() => run(() => remove(line.variantId))}>
                    <Icon name="trash" size={18} />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mini-cart__foot">
            <p className="mini-cart__subtotal">
              <span>{t('cart.subtotal')}</span>
              <strong>{money((cart as NonNullable<typeof cart>).subtotal, locale)}</strong>
            </p>
            <p className="ui-muted">{t('cart.deliveryAtCheckout')}</p>
            <ButtonLink variant="primary" size="lg" block href={`/${locale}/checkout`}>
              {t('cart.checkout')}
            </ButtonLink>
            <ButtonLink block href={`/${locale}/cart`}>
              {t('cart.viewCart')}
            </ButtonLink>
          </div>
        </div>
      )}
    </Drawer>
  );
}
