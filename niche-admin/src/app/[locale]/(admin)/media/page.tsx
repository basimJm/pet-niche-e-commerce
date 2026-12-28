import { MediaScreen } from '../../../../presentation/screens/MediaScreen';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.media');

export default function Page() {
  return <MediaScreen />;
}
