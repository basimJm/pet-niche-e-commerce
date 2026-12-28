import { CustomersScreen } from '../../../../presentation/screens/CustomersScreen';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.customers');

export default function Page() {
  return <CustomersScreen />;
}
