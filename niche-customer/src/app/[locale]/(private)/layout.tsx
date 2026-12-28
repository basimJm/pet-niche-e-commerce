import type { Metadata } from 'next';
import { RequireAuth } from '../../../presentation/auth/RequireAuth';

// Private pages hold personal data: never indexed, and their data is only ever fetched in the browser with the customer's token.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function PrivateLayout({ children }: { children: React.ReactNode }) {
  return <RequireAuth>{children}</RequireAuth>;
}
