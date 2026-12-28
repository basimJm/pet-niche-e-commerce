import { Skeleton } from '@niche/ui';

export default function Loading() {
  return (
    <div role="status" aria-busy="true" style={{ padding: 'var(--space-5)' }}>
      <Skeleton height="2rem" />
      <Skeleton height="12rem" />
    </div>
  );
}
