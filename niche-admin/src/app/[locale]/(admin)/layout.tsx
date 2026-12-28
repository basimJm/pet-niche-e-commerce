import { AdminFrame } from '../../../presentation/AdminShell';
import { brand } from '../../../infrastructure/brand';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminFrame brand={brand}>{children}</AdminFrame>;
}
