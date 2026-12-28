import { BannersScreen } from '../../../../presentation/screens/crud';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.banners');

export default function Page() {
  return <BannersScreen />;
}
