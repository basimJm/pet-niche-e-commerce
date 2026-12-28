import { settings } from '../../../../infrastructure/settings';
import { NotificationsView } from '../../../../presentation/lists/NotificationsView';

export default function Page() {
  return <NotificationsView pageSize={settings.listPageSize} />;
}
