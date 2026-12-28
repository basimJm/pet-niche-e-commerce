import { type Locale } from '@niche/core';
import { translate } from '@/i18n';
import { Button, StateMessage } from '@niche/ui';
import { imageUrl } from '../domain/media';
import type { Product } from '../domain/types';
import { money } from './view-models';

export function ProductDetail({ product, locale }: { product: Product; locale: Locale }) {
  const name = product.name[locale];
  return (
    <article className="detail">
      <div className="detail__gallery">
        {product.images.map((media, index) => {
          const src = imageUrl(media, 'large');
          return src ? <img key={media.id} src={src} alt={index === 0 ? name : ''} fetchPriority={index === 0 ? 'high' : 'auto'} /> : null;
        })}
      </div>
      <div className="detail__info">
        <h1>{name}</h1>
        <p className="ui-price detail__price">
          <span>{money(product.salePrice, locale)}</span>
          {product.onSale ? <del>{money(product.price, locale)}</del> : null}
        </p>
        <p>{product.description[locale]}</p>
        {product.variants.length > 0 ? (
          <ul className="variants" aria-label="Variants">
            {product.variants.map((v) => (
              <li key={v.id} data-in-stock={v.inStock}>
                {[v.color?.name[locale], v.size].filter(Boolean).join(' · ')}
              </li>
            ))}
          </ul>
        ) : null}
        {product.inStock ? (
          <Button variant="primary" disabled>
            {translate(locale, 'product.addToCart')}
          </Button>
        ) : (
          <StateMessage kind="empty" title={translate(locale, 'product.outOfStock')} />
        )}
      </div>
    </article>
  );
}
