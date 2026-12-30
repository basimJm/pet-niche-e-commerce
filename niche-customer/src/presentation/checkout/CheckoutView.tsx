'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { checkoutTotal, createIdempotencyKeys, type BuyNowParams } from '../../application/checkout';
import { errorMessage, isApiError } from '../../application/errors';
import type { Address, Area, PlaceOrderInput } from '../../domain/types';
import { AddressForm } from '../forms/AddressForm';
import { FormError } from '../forms/fields';
import { useLoad } from '../hooks/useLoad';
import { Async, ListSkeleton } from '../states/Async';
import { PageHeading } from '../PageHeading';
import { useCart, useLocale, useServices } from '../providers/AppProviders';
import { money } from '../view-models';
import { ButtonLink } from '@/presentation/links';

interface Data {
  addresses: Address[];
  /** What is being bought: the cart, or the single buy-now item. */
  subtotal: number;
  lines: { key: string; name: string; quantity: number; total: number }[];
  minOrderValue: number;
  ready: boolean;
}

export function CheckoutView({ buyNow }: { buyNow: BuyNowParams | null }) {
  const locale = useLocale();
  const router = useRouter();
  const services = useServices();
  const cart = useCart();
  const keys = useRef(createIdempotencyKeys(() => crypto.randomUUID()));
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [area, setArea] = useState<Area | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);

  const { state, retry, reload } = useLoad<Data>(async () => {
    const addresses = await services.addresses.list();
    if (buyNow) {
      const product = await services.products.get(buyNow.productId);
      const subtotal = product.salePrice * buyNow.quantity;
      return { addresses, subtotal, lines: [{ key: buyNow.variantId, name: product.name[locale], quantity: buyNow.quantity, total: subtotal }], minOrderValue: 0, ready: product.inStock };
    }
    const current = await services.cart.get();
    return {
      addresses,
      subtotal: current.subtotal,
      lines: current.items.map((l) => ({ key: l.variantId, name: l.product.name[locale], quantity: l.quantity, total: l.lineTotal })),
      minOrderValue: current.minOrderValue,
      ready: current.checkoutReady,
    };
  }, [buyNow?.productId, buyNow?.variantId, buyNow?.quantity]);

  const addresses = state.status === 'ready' ? state.data.addresses : [];
  const chosen = addresses.find((a) => a.id === selected) ?? addresses.find((a) => a.isDefault) ?? addresses[0] ?? null;
  const chosenId = chosen?.id ?? null;
  const chosenCity = chosen?.cityId ?? null;
  const chosenArea = chosen?.areaId ?? null;

  useEffect(() => {
    if (!chosenCity) return setArea(null);
    let live = true;
    services.addresses
      .areas(chosenCity)
      .then((list) => live && setArea(list.find((a) => a.id === chosenArea) ?? null))
      .catch(() => live && setArea(null));
    return () => {
      live = false;
    };
  }, [services, chosenCity, chosenArea]);

  const fee = area?.deliveryFee ?? 0;
  const total = useMemo(() => (state.status === 'ready' ? checkoutTotal(state.data.subtotal, fee) : 0), [state, fee]);

  const place = async () => {
    const input: PlaceOrderInput = { addressId: chosenId as string, expectedTotal: total, ...(buyNow ? { buyNow } : {}) };
    setBusy(true);
    setError(null);
    try {
      const order = await services.orders.place(input, keys.current.keyFor(input));
      keys.current.reset();
      if (!buyNow) await cart.reload();
      router.replace(`/${locale}/orders/${encodeURIComponent(order.orderNumber)}?placed=1`);
    } catch (e) {
      if (isApiError(e, 'ORDER_TOTAL_CHANGED')) {
        keys.current.reset();
        await Promise.all([reload(), buyNow ? Promise.resolve() : cart.reload()]);
        setError(t('checkout.totalChanged'));
      } else if (isApiError(e, 'ORDER_MIN_VALUE_NOT_MET') || isApiError(e, 'CART_EMPTY')) {
        keys.current.reset();
        setError(errorMessage(locale, e));
      } else {
        // Same key on retry: if the first attempt actually reached the server, no second order is created.
        setError(`${t('checkout.failed')} ${errorMessage(locale, e)}`);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="section">
      <PageHeading title={t('checkout.title')} />
      <Async state={state} retry={retry} skeleton={<ListSkeleton />}>
        {(data) =>
          data.lines.length === 0 ? (
            <StateMessage kind="empty" title={t('checkout.emptyCart')} action={<ButtonLink variant="primary" href={`/${locale}/products`}>{t('cart.continue')}</ButtonLink>} />
          ) : (
            <div className="cart">
              <div className="checkout__main">
                <h2>{t('checkout.address')}</h2>
                {data.addresses.length === 0 && !adding ? <p className="ui-muted">{t('checkout.noAddresses')}</p> : null}
                <fieldset className="address-choices">
                  <legend className="visually-hidden">{t('checkout.chooseAddress')}</legend>
                  {data.addresses.map((address) => (
                    <label key={address.id} className="address-choice" data-selected={address.id === chosenId}>
                      <input type="radio" name="address" value={address.id} checked={address.id === chosenId} onChange={() => setSelected(address.id)} />
                      <span>
                        <strong>{address.label ?? address.recipientName}</strong>
                        <br />
                        {address.street}
                        {address.building ? `, ${address.building}` : ''}
                      </span>
                    </label>
                  ))}
                </fieldset>
                {adding ? (
                  <AddressForm
                    locale={locale}
                    mode="full"
                    submitLabel={t('account.addAddress')}
                    onCancel={() => setAdding(false)}
                    onSubmit={async (value) => {
                      const created = await services.addresses.create({ ...value, isDefault: data.addresses.length === 0 });
                      setSelected(created.id);
                      setAdding(false);
                      await reload();
                    }}
                  />
                ) : (
                  <Button onClick={() => setAdding(true)}>{t('checkout.newAddress')}</Button>
                )}
                <h2>{t('checkout.payment')}</h2>
                <div className="address-choice" data-selected="true">
                  <strong>{t('checkout.cod')}</strong>
                  <p className="ui-muted">{t('checkout.codText')}</p>
                </div>
              </div>
              <aside className="cart__summary" aria-label={t('checkout.summary')}>
                <h2>{t('checkout.summary')}</h2>
                <ul className="summary-lines">
                  {data.lines.map((line) => (
                    <li key={line.key}>
                      <span>
                        {line.name} × {line.quantity}
                      </span>
                      <span>{money(line.total, locale)}</span>
                    </li>
                  ))}
                </ul>
                <dl className="totals">
                  <div>
                    <dt>{t('cart.subtotal')}</dt>
                    <dd>{money(data.subtotal, locale)}</dd>
                  </div>
                  <div>
                    <dt>{t('cart.delivery')}</dt>
                    <dd>{area ? money(fee, locale) : t('checkout.pickArea')}</dd>
                  </div>
                  <div className="totals__grand">
                    <dt>{t('checkout.total')}</dt>
                    <dd>{money(total, locale)}</dd>
                  </div>
                </dl>
                {!data.ready ? <p className="form-error" role="alert">{data.minOrderValue > 0 && data.subtotal < data.minOrderValue ? t('checkout.minOrder', { amount: money(data.minOrderValue, locale) }) : t('cart.fix')}</p> : null}
                <FormError message={error} />
                <Button variant="primary" disabled={busy || !data.ready || !chosenId || !area} onClick={place}>
                  {busy ? t('checkout.placing') : t('checkout.place')}
                </Button>
              </aside>
            </div>
          )
        }
      </Async>
    </section>
  );
}
