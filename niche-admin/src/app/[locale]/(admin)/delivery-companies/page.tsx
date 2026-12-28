import { DeliveryCompaniesScreen } from '../../../../presentation/screens/crud';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.delivery');

export default function Page() {
  return <DeliveryCompaniesScreen />;
}
