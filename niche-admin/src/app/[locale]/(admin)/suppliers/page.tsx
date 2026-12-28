import { SuppliersScreen } from '../../../../presentation/screens/crud';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.suppliers');

export default function Page() {
  return <SuppliersScreen />;
}
