import { SystemScreen } from '../../../../presentation/screens/SystemScreens';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.system');

export default function Page() {
  return <SystemScreen />;
}
