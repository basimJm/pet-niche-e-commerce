import { localized, type BrandConfig, type Locale } from '@niche/core';
import { translate } from '@/i18n';
import { Container, PreferencesControl } from '@niche/ui';
import { HeaderActions } from './HeaderActions';
import { LocaleSwitch } from './LocaleSwitch';
import { SearchBar } from './SearchBar';
import { AppLink } from '@/presentation/links';

export function Header({ locale, brand }: { locale: Locale; brand: BrandConfig }) {
  const name = localized(brand.name, locale);
  return (
    <>
      <p className="announce">{translate(locale, 'chrome.announcement')}</p>
      <header className="site-header">
        <Container>
          <div className="site-header__bar">
            <nav aria-label={translate(locale, 'nav.main')} className="nav">
              <AppLink href={`/${locale}`}>{translate(locale, 'nav.home')}</AppLink>
              <AppLink href={`/${locale}/products`}>{translate(locale, 'nav.shop')}</AppLink>
            </nav>
            <AppLink className="brand" href={`/${locale}`} aria-label={translate(locale, 'chrome.brandHome', { name })}>
              <img src={brand.logo.src} alt="" width={32} height={32} />
              <span>{name}</span>
            </AppLink>
            <div className="site-header__tools">
              <div className="site-header__search">
                <SearchBar locale={locale} />
              </div>
              <div className="site-header__icons">
                <HeaderActions locale={locale} />
                <LocaleSwitch locale={locale} />
                <PreferencesControl locale={locale} />
              </div>
            </div>
          </div>
        </Container>
      </header>
    </>
  );
}
