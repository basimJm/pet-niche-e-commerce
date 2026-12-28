import { SupplierDetailScreen } from '../../../../../presentation/screens/PartnerDetails';
import { sectionTitle } from '../../../section';

export const generateMetadata = sectionTitle('admin.nav.suppliers');

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SupplierDetailScreen id={id} />;
}
