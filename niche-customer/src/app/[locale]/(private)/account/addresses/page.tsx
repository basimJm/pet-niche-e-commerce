import { AddressesView } from '../../../../../presentation/account/AddressesView';
import { settings } from '../../../../../infrastructure/settings';

export default function AddressesPage() {
  return <AddressesView limit={settings.addressLimit} />;
}
