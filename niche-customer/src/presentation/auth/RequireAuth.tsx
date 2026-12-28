'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { translate } from '@/i18n';
import { Skeleton } from '@niche/ui';
import { useAuth, useLocale } from '../providers/AppProviders';

/** Private pages: guests are sent to sign in and come back afterwards. Nothing private renders for a guest. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (status !== 'guest') return;
    const next = pathname + window.location.search;
    router.replace(`/${locale}/login?next=${encodeURIComponent(next)}`);
  }, [status, locale, pathname, router]);

  if (status !== 'authed') {
    return (
      <div className="page-skeleton" aria-busy="true" aria-label={translate(locale, 'auth.restoring')} role="status">
        <Skeleton width="40%" height="2rem" />
        <Skeleton height="8rem" />
        <Skeleton height="8rem" />
      </div>
    );
  }
  return <>{children}</>;
}
