import type { Locale } from '@niche/core';
import { ButtonLink, StateMessage } from '@niche/ui';
import { translate } from '@/i18n';

/** Error and maintenance state for server rendered pages. Retry is a plain link, so it works without JavaScript. */
export function ServerError({ locale, maintenance, retryHref }: { locale: Locale; maintenance: boolean; retryHref: string }) {
  return (
    <StateMessage
      kind="error"
      title={translate(locale, maintenance ? 'states.maintenanceTitle' : 'states.errorTitle')}
      action={
        <>
          <p>{translate(locale, maintenance ? 'states.maintenanceText' : 'states.errorText')}</p>
          <ButtonLink data-reload href={retryHref}>
            {translate(locale, 'common.retry')}
          </ButtonLink>
        </>
      }
    />
  );
}
