import { ProductFormScreen } from '../../../../../presentation/screens/ProductFormScreen';
import { sectionTitle } from '../../../section';

export const generateMetadata = sectionTitle('admin.nav.products');

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProductFormScreen id={id} />;
}
