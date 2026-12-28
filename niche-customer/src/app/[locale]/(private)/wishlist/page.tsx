import { settings } from '../../../../infrastructure/settings';
import { WishlistView } from '../../../../presentation/lists/WishlistView';

export default function Page() {
  return <WishlistView pageSize={settings.listPageSize} />;
}
