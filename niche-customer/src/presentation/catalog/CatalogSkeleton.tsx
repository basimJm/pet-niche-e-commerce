import { Skeleton } from '@niche/ui';
import { ProductGridSkeleton } from '../sections';

export function CatalogSkeleton() {
  return (
    <div role="status" aria-busy="true" className="page-skeleton">
      <Skeleton width="35%" height="2.25rem" />
      <Skeleton height="3rem" />
      <ProductGridSkeleton count={8} />
    </div>
  );
}
