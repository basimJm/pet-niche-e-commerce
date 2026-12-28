import { PagesScreen } from '../../../../presentation/screens/ContentScreens';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.pages');

export default function Page() {
  return <PagesScreen />;
}
