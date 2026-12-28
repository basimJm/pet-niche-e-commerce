import { localized, type BrandConfig, type Locale } from '@niche/core';
import { translate } from '@/i18n';
import { Container, PreferencesControl } from '@niche/ui';

export function Header({ locale, brand }: { locale: Locale; brand: BrandConfig }) {
  const other: Locale = locale === 'ar' ? 'en' : 'ar';
  return (
    <header className="site-header">
      <Container>
        <div className="site-header__bar">
          <a className="brand" href={`/${locale}`}>
            <img src={brand.logo.src} alt="" width={36} height={36} />
            <span>{localized(brand.name, locale)}</span>
          </a>
          <nav aria-label="Main" className="nav">
            <a href={`/${locale}`}>{translate(locale, 'nav.home')}</a>
            <a href={`/${locale}/products`}>{translate(locale, 'nav.shop')}</a>
          </nav>
          <div className="site-header__tools">
            <a className="lang" href={`/${other}`} hrefLang={other} lang={other}>
              {other === 'ar' ? 'العربية' : 'English'}
            </a>
            <PreferencesControl locale={locale} />
          </div>
        </div>
      </Container>
    </header>
  );
}
