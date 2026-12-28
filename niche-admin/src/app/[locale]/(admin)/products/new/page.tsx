import { ProductFormScreen } from '../../../../../presentation/screens/ProductFormScreen';
import { sectionTitle } from '../../../section';

export const generateMetadata = sectionTitle('admin.nav.products');

export default function Page() {
  return <ProductFormScreen />;
}
