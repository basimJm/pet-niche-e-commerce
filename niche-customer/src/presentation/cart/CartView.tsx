'use client';

import { useState } from 'react';
import type { Locale } from '@niche/core';
import { Button, StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { errorMessage } from '../../application/errors';
import { imageUrl } from '../../domain/media';
import { variantLabel } from '../../domain/product';
import type { Cart, CartLine } from '../../domain/types';
import type { LoadState } from '../hooks/useLoad';
import { TrashIcon } from '../icons';
import { Async, ListSkeleton } from '../states/Async';
import { PageHeading } from '../PageHeading';
import { useCart, useLocale, useToast } from '../providers/AppProviders';
import { money, productPath } from '../view-models';
import { AppLink, ButtonLink } from '@/presentation/links';

export function issueText(locale: Locale, line: CartLine): string | null {
  if (line.issue === 'unavailable') return translate(locale, 'cart.issueUnavailable');
  if (line.issue === 'insufficient_stock') return translate(locale, 'cart.issueLimited', { max: line.maxQuantity });
  return null;
}

export function CartTotals({ locale, subtotal, minOrderValue, meetsMinimumOrder }: { locale: Locale; subtotal: number; minOrderValue: number; meetsMinimumOrder: boolean }) {
  return (
    <dl className="totals">
      <div>
        <dt>{translate(locale, 'cart.subtotal')}</dt>
        <dd>{money(subtotal, locale)}</dd>
      </div>
      <div>
        <dt>{translate(locale, 'cart.delivery')}</dt>
        <dd>{translate(locale, 'cart.deliveryAtCheckout')}</dd>
      </div>
      {!meetsMinimumOrder ? (
        <p className="form-error" role="alert">
          {translate(locale, 'cart.minOrder', { amount: money(minOrderValue, locale) })}
        </p>
      ) : null}
    </dl>
  );
}

export function CartView() {
  const locale = useLocale();
  const cart = useCart();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);

  const run = async (action: () => Promise<unknown>, success?: string) => {
    setError(null);
    try {
      await action();
      if (success) toast(success);
    } catch (e) {
      setError(errorMessage(locale, e));
    }
  };

  const state: LoadState<Cart> = cart.status === 'error' ? { status: 'error', error: new Error('cart') } : cart.cart ? { status: 'ready', data: cart.cart } : { status: 'loading' };

  return (
    <section className="section">
      <PageHeading title={t('cart.title')} />
      <Async state={state} retry={() => void cart.reload()} skeleton={<ListSkeleton />}>
        {(data) =>
          data.items.length === 0 ? (
            <StateMessage kind="empty" title={t('cart.empty')} action={<><p>{t('cart.emptyText')}</p><ButtonLink variant="primary" href={`/${locale}/products`}>{t('cart.continue')}</ButtonLink></>} />
          ) : (
            <div className="cart">
              <ul className="cart__lines" aria-busy={cart.busy}>
                {data.items.map((line) => {
                  const issue = issueText(locale, line);
                  const src = imageUrl(line.variant.image ?? line.product.image, 'thumb');
                  const label = variantLabel({ ...line.variant, inStock: true, images: [] }, locale);
                  const name = line.product.name[locale];
                  return (
                    <li key={line.variantId} className="cart-line" data-issue={issue ? 'true' : undefined}>
                      {src ? <img src={src} alt="" loading="lazy" /> : <span className="cart-line__img" />}
                      <div className="cart-line__info">
                        <AppLink href={productPath(locale, line.product.slug)}>{name}</AppLink>
                        {label ? <p className="ui-muted">{label}</p> : null}
                        <p className="ui-price">
                          <span>{money(line.salePrice, locale)}</span>
                          {line.salePrice !== line.unitPrice ? <del>{money(line.unitPrice, locale)}</del> : null}
                        </p>
                        {issue ? <p className="form-error" role="alert">{issue}</p> : null}
                      </div>
                      <div className="stepper" role="group" aria-label={t('cart.quantity', { name })}>
                        <button type="button" aria-label={t('cart.decrease')} disabled={cart.busy || line.quantity <= 1} onClick={() => run(() => cart.setQuantity(line.variantId, line.quantity - 1))}>−</button>
                        <output aria-live="polite">{line.quantity}</output>
                        <button type="button" aria-label={t('cart.increase')} disabled={cart.busy || line.quantity >= line.maxQuantity} onClick={() => run(() => cart.setQuantity(line.variantId, line.quantity + 1))}>+</button>
                      </div>
                      <p className="cart-line__total">{money(line.lineTotal, locale)}</p>
                      <button type="button" className="icon-button" aria-label={`${t('cart.remove')}: ${name}`} disabled={cart.busy} onClick={() => run(() => cart.remove(line.variantId), t('cart.removed'))}>
                        <TrashIcon />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <aside className="cart__summary" aria-label={t('cart.summary')}>
                <h2>{t('cart.summary')}</h2>
                <CartTotals locale={locale} subtotal={data.subtotal} minOrderValue={data.minOrderValue} meetsMinimumOrder={data.meetsMinimumOrder} />
                {error ? <p className="form-error" role="alert">{error}</p> : null}
                {data.items.some((l) => l.issue) ? <p className="ui-muted">{t('cart.fix')}</p> : null}
                <ButtonLink variant="primary" href={data.checkoutReady ? `/${locale}/checkout` : '#'} aria-disabled={!data.checkoutReady} tabIndex={data.checkoutReady ? undefined : -1} onClick={(e) => !data.checkoutReady && e.preventDefault()}>
                  {t('cart.checkout')}
                </ButtonLink>
                <Button disabled={cart.busy} onClick={() => run(() => cart.clear(), t('cart.cleared'))}>
                  {t('cart.clear')}
                </Button>
              </aside>
            </div>
          )
        }
      </Async>
    </section>
  );
}
