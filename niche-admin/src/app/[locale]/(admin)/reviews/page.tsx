import { ReviewsScreen } from '../../../../presentation/screens/ContentScreens';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.reviews');

export default function Page() {
  return <ReviewsScreen />;
}
