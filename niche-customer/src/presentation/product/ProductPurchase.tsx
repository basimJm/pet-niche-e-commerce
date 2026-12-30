'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { Locale } from '@niche/core';
import { Button, Icon, StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { errorMessage } from '../../application/errors';
import { defaultVariant, galleryFor, quantityOptions, variantLabel } from '../../domain/product';
import type { Product } from '../../domain/types';
import { settings } from '../../infrastructure/settings';
import { money } from '../view-models';
import { useAuth, useCart, useToast } from '../providers/AppProviders';
import { useCartDrawer } from '../cart/drawer-store';
import { WishlistButton } from '../WishlistButton';
import { Gallery } from './Gallery';
import { Stars } from './Stars';

/** Gallery, price and the buying controls. Price and stock come straight from the API response. */
export function ProductPurchase({ product, locale, maxQuantity = settings.quantityFallbackMax }: { product: Product; locale: Locale; maxQuantity?: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const auth = useAuth();
  const cart = useCart();
  const toast = useToast();
  const drawer = useCartDrawer();
  const [added, setAdded] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);
  const [barVisible, setBarVisible] = useState(false);
  const [variantId, setVariantId] = useState(defaultVariant(product)?.id ?? null);
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<'cart' | 'buy' | null>(null);
  const variant = product.variants.find((v) => v.id === variantId) ?? null;
  const picked = variant as NonNullable<typeof variant>; // the buttons are disabled until a variant is chosen
  const canBuy = product.inStock && variant !== null && variant.inStock;
  const name = product.name[locale];
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);

  // The phone buy bar appears once the main buttons have scrolled out of view.
  useEffect(() => {
    const node = actionsRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setBarVisible(!(entry as IntersectionObserverEntry).isIntersecting));
    observer.observe(node);
    return () => observer.disconnect();
  }, [product.inStock]);

  const needLogin = () => {
    router.push(`/${locale}/login?next=${encodeURIComponent(pathname)}`);
  };

  const addToCart = async () => {
    if (auth.status !== 'authed') return needLogin();
    setPending('cart');
    setError(null);
    setAdded(false);
    try {
      await cart.add(product.id, picked.id, quantity);
      toast(t('product.added'));
      setAdded(true);
      drawer.show();
    } catch (e) {
      setError(errorMessage(locale, e));
    } finally {
      setPending(null);
    }
  };

  const buyNow = () => {
    const target = `/${locale}/checkout?buyNow=1&productId=${encodeURIComponent(product.id)}&variantId=${encodeURIComponent(picked.id)}&quantity=${quantity}`;
    if (auth.status !== 'authed') router.push(`/${locale}/login?next=${encodeURIComponent(target)}`);
    else router.push(target);
  };

  return (
    <article className="detail">
      <Gallery locale={locale} name={name} images={galleryFor(product, variant)} />
      <div className="detail__info">
        <div className="detail__head">
          <h1>{name}</h1>
          <WishlistButton productId={product.id} />
        </div>
        {product.rating.count > 0 ? (
          <a className="detail__rating" href="#reviews">
            <Stars locale={locale} average={product.rating.average} />
            <span>{t('product.reviewsCount', { count: product.rating.count })}</span>
          </a>
        ) : null}
        <p className="ui-price detail__price">
          <span>{money(product.salePrice, locale)}</span>
          {product.onSale ? <del>{money(product.price, locale)}</del> : null}
          {product.onSale ? <span className="ui-badge detail__badge">{t('product.sale')}</span> : null}
        </p>
        <p className="detail__description">{product.description[locale]}</p>

        {product.variants.length > 0 ? (
          <fieldset className="variants">
            <legend>{t('product.variants')}</legend>
            {product.variants.map((v) => (
              <label key={v.id} className="variant" data-in-stock={v.inStock}>
                <input type="radio" name="variant" value={v.id} checked={v.id === variantId} disabled={!v.inStock} onChange={() => setVariantId(v.id)} />
                <span>{variantLabel(v, locale) || v.sku}</span>
                {!v.inStock ? <small>{t('product.outOfStock')}</small> : null}
              </label>
            ))}
          </fieldset>
        ) : null}

        {product.inStock ? (
          <>
            <label className="quantity">
              <span>{t('product.quantity')}</span>
              <select value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>
                {quantityOptions(maxQuantity).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="detail__actions" ref={actionsRef}>
              <Button variant="primary" disabled={!canBuy || pending !== null || cart.busy} onClick={addToCart}>
                {added ? <Icon name="check" size={18} /> : null}
                {added ? t('cart.justAdded') : t('product.addToCart')}
              </Button>
              <Button disabled={!canBuy || pending !== null} onClick={buyNow}>
                {t('product.buyNow')}
              </Button>
            </div>
            <p className="ui-visually-hidden" role="status">
              {added ? t('product.added') : ''}
            </p>
            {!variant && product.variants.length > 0 ? <p className="ui-muted">{t('product.chooseVariant')}</p> : null}
          </>
        ) : (
          <StateMessage kind="empty" title={t('product.outOfStock')} />
        )}
        <ul className="perks">
          {(['Delivery', 'Cod', 'Quality'] as const).map((key) => (
            <li key={key}>
              <Icon name={key === 'Delivery' ? 'truck' : key === 'Cod' ? 'tag' : 'shield'} size={20} />
              <span>{t(`product.perk${key}`)}</span>
            </li>
          ))}
        </ul>
        <details className="accordion" open>
          <summary>{t('product.detailsTitle')}</summary>
          <dl className="specs">
            {variant ? <div><dt>{t('product.detailSku')}</dt><dd dir="ltr">{variant.sku}</dd></div> : null}
            {variant?.size ? <div><dt>{t('product.detailSize')}</dt><dd>{variant.size}</dd></div> : null}
            {variant?.color ? <div><dt>{t('product.detailColor')}</dt><dd>{variant.color.name[locale]}</dd></div> : null}
          </dl>
        </details>
        <details className="accordion">
          <summary>{t('product.delivery')}</summary>
          <p>{t('product.deliveryText')}</p>
        </details>
        <details className="accordion">
          <summary>{t('product.returnsTitle')}</summary>
          <p>{t('product.returnsText')}</p>
        </details>
      </div>
      {canBuy ? (
        <div className="buybar" data-visible={barVisible} aria-hidden={!barVisible} inert={!barVisible}>
          <div className="buybar__info">
            <strong>{name}</strong>
            <span className="ui-price">{money(product.salePrice, locale)}</span>
          </div>
          <Button variant="primary" disabled={pending !== null || cart.busy} onClick={addToCart}>
            {t('product.quickAdd')}
          </Button>
        </div>
      ) : null}
    </article>
  );
}
