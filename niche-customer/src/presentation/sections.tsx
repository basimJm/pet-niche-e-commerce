import { type Locale } from '@niche/core';
import { translate } from '@/i18n';
import { ButtonLink, ProductCard, ProductCardSkeleton, StateMessage } from '@niche/ui';
import type { Section } from '../application/home';
import { imageUrl } from '../domain/media';
import type { Category, ProductCard as ProductCardData } from '../domain/types';
import { toCardProps } from './view-models';

export function ProductGrid({ products, locale }: { products: ProductCardData[]; locale: Locale }) {
  return (
    <ul className="grid">
      {products.map((p) => (
        <li key={p.id}>
          <ProductCard {...toCardProps(p, locale)} />
        </li>
      ))}
    </ul>
  );
}

export function ProductGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <ul className="grid" aria-busy="true">
      {Array.from({ length: count }, (_, i) => (
        <li key={i}>
          <ProductCardSkeleton />
        </li>
      ))}
    </ul>
  );
}

/** A titled product list that shows its own empty and error states. */
export function ProductSection({ title, section, locale, id }: { title: string; section: Section<ProductCardData[]>; locale: Locale; id: string }) {
  return (
    <section className="section" aria-labelledby={id}>
      <h2 id={id} className="section__title">
        {title}
      </h2>
      {section.status === 'ok' ? <ProductGrid products={section.data} locale={locale} /> : null}
      {section.status === 'empty' ? <StateMessage kind="empty" title={translate(locale, 'common.empty')} /> : null}
      {section.status === 'error' ? <StateMessage kind="error" title={translate(locale, 'common.error')} action={<ButtonLink href={`/${locale}`}>{translate(locale, 'common.retry')}</ButtonLink>} /> : null}
    </section>
  );
}

export function CategoryTiles({ categories, locale }: { categories: Category[]; locale: Locale }) {
  return (
    <ul className="tiles">
      {categories.map((c) => {
        const src = imageUrl(c.image, 'thumb');
        return (
          <li key={c.id}>
            <a className="tile" href={`/${locale}/products?categoryId=${encodeURIComponent(c.id)}`}>
              {src ? <img src={src} alt="" loading="lazy" /> : null}
              <span>{c.name[locale]}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
