import { CategoriesScreen } from '../../../../presentation/screens/crud';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.categories');

export default function Page() {
  return <CategoriesScreen />;
}
