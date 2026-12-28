import { BroadcastsScreen } from '../../../../presentation/screens/ContentScreens';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.notifications');

export default function Page() {
  return <BroadcastsScreen />;
}
