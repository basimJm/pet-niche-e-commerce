import { localized, type BrandConfig, type Locale } from '@niche/core';
import { translate } from '@/i18n';
import { Container } from '@niche/ui';
import type { PageLink } from '../../domain/types';
import { AppLink } from '@/presentation/links';

export function Footer({ locale, brand, pages }: { locale: Locale; brand: BrandConfig; pages: PageLink[] }) {
  const name = localized(brand.name, locale);
  return (
    <footer className="footer">
      <Container>
        <div className="footer__grid">
          <div className="footer__intro">
            <p className="footer__tagline">{translate(locale, 'footer.tagline')}</p>
          </div>
          <nav aria-label={translate(locale, 'pages.footer')}>
            <p className="footer__heading">{translate(locale, 'footer.help')}</p>
            <ul>
              {pages.map((page) => (
                <li key={page.slug}>
                  <AppLink href={`/${locale}/pages/${encodeURIComponent(page.slug)}`}>{page.title[locale]}</AppLink>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label={translate(locale, 'footer.shop')}>
            <p className="footer__heading">{translate(locale, 'footer.shop')}</p>
            <ul>
              <li><AppLink href={`/${locale}/products`}>{translate(locale, 'catalog.title')}</AppLink></li>
              <li><AppLink href={`/${locale}/search`}>{translate(locale, 'search.title')}</AppLink></li>
            </ul>
          </nav>
        </div>
        <p className="footer__mark" aria-hidden="true" data-text={name} />
        <p className="footer__legal">
          © {new Date().getFullYear()} {name}. {translate(locale, 'footer.rights')}
        </p>
      </Container>
    </footer>
  );
}
