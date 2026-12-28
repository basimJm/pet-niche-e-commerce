import { localized, type BrandConfig, type Locale } from '@niche/core';
import { translate } from '@/i18n';

import type { Banner } from '../domain/types';
import { safeInternalPath } from '../domain/links';
import { imageUrl } from '../domain/media';
import { ButtonLink } from '@/presentation/links';

/** Uses the first banner from the API; only relative links the API returns are followed. */
export function Hero({ banner, brand, locale }: { banner: Banner | null; brand: BrandConfig; locale: Locale }) {
  const title = banner ? banner.title[locale] : localized(brand.name, locale);
  const subtitle = banner?.subtitle ? banner.subtitle[locale] : localized(brand.tagline, locale);
  const src = imageUrl(banner?.image);
  const link = `/${locale}${safeInternalPath(banner?.ctaLink, '/products')}`;
  return (
    <section className="hero">
      <div className="hero__text">
        <h1 className="hero__title">{title}</h1>
        <p className="hero__subtitle">{subtitle}</p>
        <ButtonLink variant="primary" href={link}>
          {banner?.ctaLabel ? banner.ctaLabel[locale] : translate(locale, 'home.shopNow')}
        </ButtonLink>
      </div>
      {src ? (
        <div className="hero__media">
          <img src={src} alt="" fetchPriority="high" />
        </div>
      ) : null}
    </section>
  );
}
