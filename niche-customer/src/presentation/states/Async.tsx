'use client';

import type { ReactNode } from 'react';
import { Button, Skeleton, StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { errorMessage, isUnavailable } from '../../application/errors';
import type { LoadState } from '../hooks/useLoad';
import { useLocale } from '../providers/AppProviders';

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  const locale = useLocale();
  return (
    <div className="page-skeleton" role="status" aria-busy="true" aria-label={translate(locale, 'common.loading')}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height="6rem" />
      ))}
    </div>
  );
}

/** Loading skeleton, error (with retry and maintenance wording on 503) or the ready content. */
export function Async<T>({ state, retry, skeleton, children }: { state: LoadState<T>; retry: () => void; skeleton?: ReactNode; children: (data: T) => ReactNode }) {
  const locale = useLocale();
  if (state.status === 'loading') return <>{skeleton ?? <ListSkeleton />}</>;
  if (state.status === 'error') {
    return (
      <StateMessage
        kind="error"
        title={isUnavailable(state.error) ? translate(locale, 'states.maintenanceTitle') : translate(locale, 'states.errorTitle')}
        action={
          <>
            <p>{errorMessage(locale, state.error)}</p>
            <Button onClick={retry}>{translate(locale, 'common.retry')}</Button>
          </>
        }
      />
    );
  }
  return <>{children(state.data)}</>;
}
