import { StateMessage, ButtonLink } from '@niche/ui';
import { translate } from '@/i18n';

export default function NotFound() {
  return <StateMessage kind="empty" title={translate('en', 'common.empty')} action={<ButtonLink href="/">{translate('en', 'admin.nav.dashboard')}</ButtonLink>} />;
}
