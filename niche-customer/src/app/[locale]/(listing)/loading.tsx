import { Skeleton } from '@niche/ui';
import { ProductGridSkeleton } from '../../../presentation/sections';

export default function Loading() {
  return (
    <div role="status" aria-busy="true">
      <Skeleton height="18rem" />
      <ProductGridSkeleton count={8} />
    </div>
  );
}
