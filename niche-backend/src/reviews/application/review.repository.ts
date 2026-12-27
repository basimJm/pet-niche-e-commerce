import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import type { RatingSummary, Review } from '../domain/review.js';

export interface AdminReviewFilter {
  productId?: string;
  customerId?: string;
  rating?: number;
  hidden?: boolean;
  search?: string;
}

export abstract class ReviewRepository {
  /** Creates the review or edits the existing one of the same (customer, product); a hidden review stays hidden. */
  abstract upsert(input: { productId: string; customerId: string; authorName: string; rating: number; comment: string }, now: Date): Promise<{ review: Review; created: boolean }>;
  abstract findById(id: string): Promise<Review | null>;
  abstract findMine(customerId: string, productId: string): Promise<Review | null>;
  abstract listMine(customerId: string, page: PageRequest): Promise<{ items: Review[]; total: number }>;
  /** Visible reviews of a product. */
  abstract listVisible(productId: string, filter: { rating?: number }, page: PageRequest, sort: SortSpec[]): Promise<{ items: Review[]; total: number }>;
  abstract listAdmin(filter: AdminReviewFilter, page: PageRequest, sort: SortSpec[]): Promise<{ items: Review[]; total: number }>;
  abstract setHidden(id: string, hidden: boolean, reason: string | undefined, now: Date): Promise<Review | null>;
  /** Rating summary over the visible reviews of a product. */
  abstract summary(productId: string): Promise<RatingSummary>;
}
