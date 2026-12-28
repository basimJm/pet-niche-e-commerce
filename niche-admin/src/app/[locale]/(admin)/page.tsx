import { DashboardScreen } from '../../../presentation/screens/DashboardScreen';
import { sectionTitle } from '../section';

export const generateMetadata = sectionTitle('admin.nav.dashboard');

export default function DashboardPage() {
  return <DashboardScreen />;
}
