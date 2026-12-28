import { OrderDetailScreen } from '../../../../../presentation/screens/OrderDetailScreen';
import { sectionTitle } from '../../../section';

export const generateMetadata = sectionTitle('admin.nav.orders');

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrderDetailScreen id={id} />;
}
