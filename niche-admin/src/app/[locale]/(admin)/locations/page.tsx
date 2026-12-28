import { LocationsScreen } from '../../../../presentation/screens/crud';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.locations');

export default function Page() {
  return <LocationsScreen />;
}
