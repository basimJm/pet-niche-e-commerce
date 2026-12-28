'use client';

import { useParams } from 'next/navigation';
import { DEFAULT_LOCALE, isLocale } from '@niche/core';
import { Button, StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { isUnavailable } from '../../application/errors';

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  const { locale: raw } = useParams<{ locale: string }>();
  const locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const maintenance = isUnavailable(error);
  return (
    <StateMessage
      kind="error"
      title={translate(locale, maintenance ? 'states.maintenanceTitle' : 'states.errorTitle')}
      action={
        <>
          <p>{translate(locale, maintenance ? 'states.maintenanceText' : 'states.errorText')}</p>
          <Button onClick={reset}>{translate(locale, 'common.retry')}</Button>
        </>
      }
    />
  );
}
