import { localized, type BrandConfig, type Locale } from '@niche/core';
import { translate } from '@/i18n';

import type { Banner } from '../domain/types';
import { safeInternalPath } from '../domain/links';
import { imageUrl } from '../domain/media';
import { Icon } from '@niche/ui';
import { ButtonLink } from '@/presentation/links';

/** Uses the first banner from the API; only relative links the API returns are followed. */
export function Hero({ banner, brand, locale }: { banner: Banner | null; brand: BrandConfig; locale: Locale }) {
  const title = banner ? banner.title[locale] : localized(brand.name, locale);
  const subtitle = banner?.subtitle ? banner.subtitle[locale] : localized(brand.tagline, locale);
  const src = imageUrl(banner?.image);
  const link = `/${locale}${safeInternalPath(banner?.ctaLink, '/products')}`;
  const eyebrow = translate(locale, 'home.heroEyebrow');
  return (
    <section className="hero bleed" aria-labelledby="hero-title">
      <div className="hero__text">
        <p className="hero__eyebrow">{eyebrow}</p>
        <h1 id="hero-title" className="hero__title">
          {title}
        </h1>
        <p className="hero__subtitle">{subtitle}</p>
        <div className="hero__actions">
          <ButtonLink variant="primary" size="lg" href={link}>
            {banner?.ctaLabel ? banner.ctaLabel[locale] : translate(locale, 'home.shopNow')}
          </ButtonLink>
          <ButtonLink size="lg" href="#categories">
            {translate(locale, 'home.browse')}
          </ButtonLink>
        </div>
      </div>
      {src ? (
        <div className="hero__media">
          <img src={src} alt="" fetchPriority="high" />
        </div>
      ) : null}
    </section>
  );
}

export function ValueStrip({ locale }: { locale: Locale }) {
  const items = [
    { icon: 'truck', key: 'Delivery' },
    { icon: 'tag', key: 'Cod' },
    { icon: 'shield', key: 'Quality' },
  ] as const;
  return (
    <ul className="values">
      {items.map(({ icon, key }) => (
        <li key={key}>
          <Icon name={icon} size={26} />
          <div>
            <strong>{translate(locale, `home.value${key}Title`)}</strong>
            <p>{translate(locale, `home.value${key}Text`)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
