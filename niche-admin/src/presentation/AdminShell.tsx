'use client';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { localized, type BrandConfig } from '@niche/core';
import { PreferencesControl, SkipLink } from '@niche/ui';
import { NAVIGATION } from '../domain/navigation';
import { useAuth, useLocale } from './context';
import { usePathname, useRouter } from './navigation';
import { LoadingState } from './kit/states';
import { VersionWatcher } from './VersionWatcher';

/** Which sidebar item owns the current URL (dashboard is the empty path, the others match by prefix). */
export function currentSection(pathname: string, locale: string): string {
  const rest = pathname.replace(new RegExp(`^/${locale}`), '') || '/';
  const match = NAVIGATION.find((item) => item.path !== '' && (rest === item.path || rest.startsWith(`${item.path}/`)));
  return match ? match.id : 'dashboard';
}

export function AdminShell({ brand, children }: { brand: BrandConfig; children: ReactNode }) {
  const { locale, t, href } = useLocale();
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const other = locale === 'ar' ? 'en' : 'ar';
  const current = currentSection(pathname, locale);
  const rest = pathname.replace(new RegExp(`^/${locale}`), '');
  useEffect(() => setMenu(false), [pathname]);
  return (
    <div className="shell">
      <SkipLink href="#main">{t('common.skipToContent')}</SkipLink>
      <aside className="shell__side" data-open={menu || undefined}>
        <div className="shell__brand">
          <Link className="brand" href={href('')}>
            <img src={brand.logo.src} alt="" width={32} height={32} />
            <span>{localized(brand.name, locale)}</span>
          </Link>
          <button type="button" className="icon-button shell__menu" aria-expanded={menu} aria-controls="main-nav" onClick={() => setMenu(!menu)}>
            {t('admin.common.menu')}
          </button>
        </div>
        <nav id="main-nav" aria-label={t('admin.common.mainNav')}>
          <ul>
            {NAVIGATION.map((item) => (
              <li key={item.id}>
                <Link href={href(item.path)} aria-current={item.id === current ? 'page' : undefined}>
                  {t(item.label)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className="shell__body">
        <header className="shell__top">
          <span className="shell__who">{auth.admin?.name}</span>
          <a className="lang" href={`/${other}${rest}`} hrefLang={other} lang={other}>
            {other === 'ar' ? 'العربية' : 'English'}
          </a>
          <PreferencesControl locale={locale} />
          <button
            type="button"
            className="link-button"
            onClick={async () => {
              await auth.logout();
              router.replace(href('/login'));
            }}
          >
            {t('admin.common.logout')}
          </button>
        </header>
        <VersionWatcher />
        <main id="main" tabIndex={-1} className="shell__main">
          {children}
        </main>
      </div>
    </div>
  );
}

/** Route guard: nothing of the admin renders until the session is restored; without one the visitor goes to the login page. */
export function AdminFrame({ brand, children }: { brand: BrandConfig; children: ReactNode }) {
  const { status } = useAuth();
  const { href } = useLocale();
  const router = useRouter();
  useEffect(() => {
    if (status === 'anonymous') router.replace(href('/login'));
  }, [status, router, href]);
  if (status !== 'authenticated') {
    return (
      <main className="guard">
        <LoadingState rows={3} />
      </main>
    );
  }
  return <AdminShell brand={brand}>{children}</AdminShell>;
}
