'use client';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { localized, type BrandConfig } from '@niche/core';
import { Avatar, Icon, PreferencesControl, SkipLink } from '@niche/ui';
import { NAV_GROUPS, NAVIGATION } from '../domain/navigation';
import { CommandPalette } from './CommandPalette';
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
  const [palette, setPalette] = useState(false);
  const other = locale === 'ar' ? 'en' : 'ar';
  const current = currentSection(pathname, locale);
  const rest = pathname.replace(new RegExp(`^/${locale}`), '');
  useEffect(() => setMenu(false), [pathname]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPalette(true);
      } else if (event.key === 'Escape') setMenu(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="shell">
      <SkipLink href="#main">{t('common.skipToContent')}</SkipLink>
      <aside id="shell-side" className="shell__side" data-open={menu || undefined}>
        <Link className="brand" href={href('')}>
          <img src={brand.logo.src} alt="" width={28} height={28} />
          <span>{localized(brand.name, locale)}</span>
        </Link>
        <nav id="main-nav" aria-label={t('admin.common.mainNav')}>
          {NAV_GROUPS.map((group) => (
            <section key={group} className="nav-group" aria-labelledby={`nav-${group}`}>
              <h2 id={`nav-${group}`}>{t(`admin.navGroup.${group}`)}</h2>
              <ul>
                {NAVIGATION.filter((item) => item.group === group).map((item) => (
                  <li key={item.id}>
                    <Link href={href(item.path)} aria-current={item.id === current ? 'page' : undefined}>
                      <Icon name={item.icon} size={18} />
                      {t(item.label)}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
        <div className="shell__user">
          <Avatar name={auth.admin?.name as string} />
          <span className="shell__who">{auth.admin?.name}</span>
          <button
            type="button"
            className="shell__logout"
            onClick={async () => {
              await auth.logout();
              router.replace(href('/login'));
            }}
          >
            <Icon name="logout" size={18} />
            <span>{t('admin.common.logout')}</span>
          </button>
        </div>
      </aside>
      <button type="button" className="shell__scrim" tabIndex={-1} aria-hidden="true" data-open={menu || undefined} onClick={() => setMenu(false)} />
      <div className="shell__body">
        <header className="shell__top">
          <button type="button" className="icon-button shell__menu" aria-expanded={menu} aria-controls="shell-side" onClick={() => setMenu(!menu)}>
            <Icon name="menu" size={20} />
            <span className="sr-only">{t('admin.common.menu')}</span>
          </button>
          <button type="button" className="shell__search" aria-label={t('admin.common.commandOpen')} onClick={() => setPalette(true)}>
            <Icon name="search" size={16} />
            <span>{t('admin.common.commandOpen')}</span>
            <kbd>⌘K</kbd>
          </button>
          <a className="lang" href={`/${other}${rest}`} hrefLang={other} lang={other}>
            {other === 'ar' ? 'العربية' : 'English'}
          </a>
          <PreferencesControl locale={locale} />
        </header>
        <VersionWatcher />
        <main id="main" tabIndex={-1} className="shell__main">
          {children}
        </main>
      </div>
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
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
