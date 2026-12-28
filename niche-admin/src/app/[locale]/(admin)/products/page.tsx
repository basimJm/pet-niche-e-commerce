import { ProductsScreen } from '../../../../presentation/screens/ProductsScreen';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.products');

export default function Page() {
  return <ProductsScreen />;
}
