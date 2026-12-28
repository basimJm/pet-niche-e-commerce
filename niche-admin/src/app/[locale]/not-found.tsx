import { StateMessage, ButtonLink } from '@niche/ui';
import { translate } from '@niche/core';

export default function NotFound() {
  return <StateMessage kind="empty" title={translate('en', 'common.empty')} action={<ButtonLink href="/">{translate('en', 'nav.home')}</ButtonLink>} />;
}
