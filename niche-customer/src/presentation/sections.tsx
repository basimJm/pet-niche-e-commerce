import { type Locale } from '@niche/core';
import { translate } from '@/i18n';
import { ProductCard, ProductCardSkeleton, Reveal, StateMessage } from '@niche/ui';
import type { Section } from '../application/home';
import { imageUrl } from '../domain/media';
import type { Category, ProductCard as ProductCardData } from '../domain/types';
import { toCardProps } from './view-models';
import { WishlistButton } from './WishlistButton';
import { AppLink, ButtonLink } from '@/presentation/links';

export function ProductGrid({ products, locale, rail = false }: { products: ProductCardData[]; locale: Locale; rail?: boolean }) {
  return (
    <ul className={rail ? 'grid grid--rail' : 'grid'}>
      {products.map((p) => (
        <li key={p.id} className="grid__item">
          <ProductCard {...toCardProps(p, locale)} cornerAction={<WishlistButton productId={p.id} />} />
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

/** Placeholder while a section streams in; the title is known, the content is not. */
export function SectionSkeleton({ title, locale, count = 4 }: { title: string; locale: Locale; count?: number }) {
  return (
    <section className="section" aria-busy="true" aria-label={translate(locale, 'common.loading')}>
      <h2 className="section__title">{title}</h2>
      <ProductGridSkeleton count={count} />
    </section>
  );
}

/** A titled product list that shows its own empty and error states. */
export function ProductSection({ title, section, locale, id }: { title: string; section: Section<ProductCardData[]>; locale: Locale; id: string }) {
  return (
    <section className="section" aria-labelledby={id}>
      <div className="section__head">
        <h2 id={id} className="section__title">
          {title}
        </h2>
        <AppLink className="section__link" href={`/${locale}/products`}>
          {translate(locale, 'home.viewAll')}
        </AppLink>
      </div>
      {section.status === 'ok' ? (
        <Reveal>
          <ProductGrid products={section.data} locale={locale} rail />
        </Reveal>
      ) : null}
      {section.status === 'empty' ? <StateMessage kind="empty" title={translate(locale, 'common.empty')} /> : null}
      {section.status === 'error' ? <StateMessage kind="error" title={translate(locale, 'common.error')} action={<ButtonLink href={`/${locale}`}>{translate(locale, 'common.retry')}</ButtonLink>} /> : null}
    </section>
  );
}

export function CategoryTiles({ categories, locale }: { categories: Category[]; locale: Locale }) {
  return (
    <section className="section" id="categories" aria-labelledby="categories-title">
      <div className="section__head">
        <h2 id="categories-title" className="section__title">
          {translate(locale, 'home.shopByCategory')}
        </h2>
      </div>
      <ul className="tiles">
        {categories.map((c, index) => {
          const src = imageUrl(c.image, 'medium');
          return (
            <li key={c.id}>
              <Reveal delay={(index % 4) * 70}>
                <AppLink className="tile" href={`/${locale}/categories/${encodeURIComponent(c.slug)}`}>
                  <span className="tile__media">{src ? <img src={src} alt="" loading="lazy" /> : null}</span>
                  <span className="tile__name">{c.name[locale]}</span>
                </AppLink>
              </Reveal>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
