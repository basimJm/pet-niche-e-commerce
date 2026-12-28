import { SettingsScreen } from '../../../../presentation/screens/SystemScreens';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.settings');

export default function Page() {
  return <SettingsScreen />;
}
