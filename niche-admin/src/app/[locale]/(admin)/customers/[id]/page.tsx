import { CustomerDetailScreen } from '../../../../../presentation/screens/CustomersScreen';
import { sectionTitle } from '../../../section';

export const generateMetadata = sectionTitle('admin.nav.customers');

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CustomerDetailScreen id={id} />;
}
