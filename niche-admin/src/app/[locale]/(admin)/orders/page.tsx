import { OrdersScreen } from '../../../../presentation/screens/OrdersScreen';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.orders');

export default function Page() {
  return <OrdersScreen />;
}
