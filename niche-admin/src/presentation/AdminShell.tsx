import { localized, type BrandConfig, type Locale } from '@niche/core';
import { translate } from '@/i18n';
import { PreferencesControl, SkipLink } from '@niche/ui';
import { NAVIGATION } from '../domain/navigation';

export function AdminShell({ locale, brand, current, children }: { locale: Locale; brand: BrandConfig; current: string; children: React.ReactNode }) {
  const other: Locale = locale === 'ar' ? 'en' : 'ar';
  return (
    <div className="shell">
      <SkipLink href="#main">{translate(locale, 'common.skipToContent')}</SkipLink>
      <aside className="shell__side">
        <a className="brand" href={`/${locale}`}>
          <img src={brand.logo.src} alt="" width={32} height={32} />
          <span>{localized(brand.name, locale)}</span>
        </a>
        <nav aria-label="Main">
          <ul>
            {NAVIGATION.map((item) => (
              <li key={item.id}>
                <a href={`/${locale}${item.path}`} aria-current={item.id === current ? 'page' : undefined}>
                  {translate(locale, item.label)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className="shell__body">
        <header className="shell__top">
          <a className="lang" href={`/${other}`} hrefLang={other} lang={other}>
            {other === 'ar' ? 'العربية' : 'English'}
          </a>
          <PreferencesControl locale={locale} />
        </header>
        <main id="main" tabIndex={-1} className="shell__main">
          {children}
        </main>
      </div>
    </div>
  );
}
