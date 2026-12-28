import { FinanceScreen } from '../../../../presentation/screens/FinanceScreen';
import { sectionTitle } from '../../section';

export const generateMetadata = sectionTitle('admin.nav.finance');

export default function Page() {
  return <FinanceScreen />;
}
