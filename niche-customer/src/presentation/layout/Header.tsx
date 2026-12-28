import { localized, type BrandConfig, type Locale } from '@niche/core';
import { translate } from '@/i18n';
import { Container, PreferencesControl } from '@niche/ui';
import { HeaderActions } from './HeaderActions';
import { LocaleSwitch } from './LocaleSwitch';
import { SearchBar } from './SearchBar';
import { AppLink } from '@/presentation/links';

export function Header({ locale, brand }: { locale: Locale; brand: BrandConfig }) {
  return (
    <header className="site-header">
      <Container>
        <div className="site-header__bar">
          <AppLink className="brand" href={`/${locale}`}>
            <img src={brand.logo.src} alt="" width={36} height={36} />
            <span>{localized(brand.name, locale)}</span>
          </AppLink>
          <nav aria-label={translate(locale, 'nav.main')} className="nav">
            <AppLink href={`/${locale}`}>{translate(locale, 'nav.home')}</AppLink>
            <AppLink href={`/${locale}/products`}>{translate(locale, 'nav.shop')}</AppLink>
          </nav>
          <div className="site-header__search">
            <SearchBar locale={locale} />
          </div>
          <div className="site-header__tools">
            <HeaderActions locale={locale} />
            <LocaleSwitch locale={locale} />
            <PreferencesControl locale={locale} />
          </div>
        </div>
      </Container>
    </header>
  );
}
