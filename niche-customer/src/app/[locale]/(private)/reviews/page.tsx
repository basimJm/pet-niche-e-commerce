import { settings } from '../../../../infrastructure/settings';
import { MyReviewsView } from '../../../../presentation/lists/MyReviewsView';

export default function Page() {
  return <MyReviewsView pageSize={settings.listPageSize} />;
}
