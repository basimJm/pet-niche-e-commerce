import type { Review } from '../domain/review.js';
import type { ProductRef } from '../application/review.service.js';

/** Public view: the author is a short label and no customer id is exposed. */
export const publicReviewView = (review: Review, verifiedBuyer: boolean) => ({
  id: review.id,
  authorName: review.authorName,
  rating: review.rating,
  comment: review.comment,
  verifiedBuyer,
  createdAt: review.createdAt,
  editedAt: review.editedAt ?? null,
});

/** The author's own review; the hide reason is internal and stays out. */
export const ownReviewView = (review: Review) => ({
  id: review.id,
  productId: review.productId,
  rating: review.rating,
  comment: review.comment,
  hidden: review.hidden,
  createdAt: review.createdAt,
  editedAt: review.editedAt ?? null,
});

/** Item of the customer's own review list: the review plus a label to link back to the product. */
export const ownReviewListItemView = (review: Review, product: ProductRef | null) => ({
  ...ownReviewView(review),
  productName: product?.name ?? null,
  productSlug: product?.slug ?? null,
});

export const adminReviewView = (review: Review, verifiedBuyer: boolean | undefined, product: ProductRef | null) => ({
  id: review.id,
  productId: review.productId,
  productName: product?.name ?? null,
  productSlug: product?.slug ?? null,
  customerId: review.customerId,
  authorName: review.authorName,
  rating: review.rating,
  comment: review.comment,
  verifiedBuyer: verifiedBuyer ?? null,
  hidden: review.hidden,
  hiddenReason: review.hiddenReason ?? null,
  hiddenAt: review.hiddenAt ?? null,
  createdAt: review.createdAt,
  editedAt: review.editedAt ?? null,
});
