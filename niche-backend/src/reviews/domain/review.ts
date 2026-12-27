export interface Review {
  id: string;
  productId: string;
  customerId: string;
  /** First name and the initial of the last name, so the public list never shows a full name. */
  authorName: string;
  rating: number;
  comment: string;
  hidden: boolean;
  hiddenReason?: string;
  hiddenAt?: Date;
  editedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface RatingSummary {
  average: number;
  count: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

export const emptySummary = (): RatingSummary => ({ average: 0, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });

export const authorLabel = (firstName: string, lastName: string): string => {
  const initial = lastName.trim().charAt(0);
  return initial ? `${firstName.trim()} ${initial}.` : firstName.trim();
};

/** Average of the visible ratings, rounded to two decimals; 0 when there are none. */
export function summarize(distribution: Partial<Record<number, number>>): RatingSummary {
  const summary = emptySummary();
  let total = 0;
  for (const rating of [1, 2, 3, 4, 5] as const) {
    const count = distribution[rating] ?? 0;
    summary.distribution[rating] = count;
    summary.count += count;
    total += rating * count;
  }
  summary.average = summary.count ? Math.round((total / summary.count) * 100) / 100 : 0;
  return summary;
}
