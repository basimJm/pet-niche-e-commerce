import { Inject, Injectable } from '@nestjs/common';
import { OrderRepository } from '../../orders/application/order.repository.js';
import { ProductService } from '../../products/application/product.service.js';
import { type PageRequest, type SortSpec } from '../../shared/application/pagination.js';
import { UNIT_OF_WORK, type UnitOfWork } from '../../shared/application/unit-of-work.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { AppError } from '../../shared/domain/app-error.js';
import { authorLabel, type RatingSummary, type Review } from '../domain/review.js';
import { ReviewRepository, type AdminReviewFilter } from './review.repository.js';

const DUPLICATE_KEY = 11000;

export interface ProductRef {
  name: { ar: string; en: string };
  slug: string;
}

@Injectable()
export class ReviewService {
  constructor(
    private readonly repo: ReviewRepository,
    private readonly products: ProductService,
    private readonly orders: OrderRepository,
    private readonly config: AppConfig,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
  ) {}

  /** Writes the new average and count to the product (and so to search) in the same transaction as the review change. */
  private async syncRating(productId: string): Promise<RatingSummary> {
    const summary = await this.repo.summary(productId);
    await this.products.setRating(productId, summary.average, summary.count);
    return summary;
  }

  /** One review per customer and product: the first call creates it, later calls edit it. It cannot be deleted. */
  async submit(
    customer: { id: string; firstName: string; lastName: string },
    productRef: string,
    input: { rating: number; comment?: string },
    now = new Date(),
  ): Promise<{ review: Review; created: boolean; summary: RatingSummary }> {
    const comment = (input.comment ?? '').trim();
    const max = this.config.get('REVIEW_COMMENT_MAX_LENGTH');
    if (comment.length > max) throw new AppError('VALIDATION_FAILED', { details: [{ field: 'comment', rule: 'maxLength' }] });
    const product = await this.products.getPublic(productRef);
    const write = () =>
      this.uow.run(async () => {
        const result = await this.repo.upsert(
          { productId: product.id, customerId: customer.id, authorName: authorLabel(customer.firstName, customer.lastName), rating: input.rating, comment },
          now,
        );
        return { ...result, summary: await this.syncRating(product.id) };
      });
    try {
      return await write();
    } catch (error) {
      // Two first submissions raced; the second one now edits the review the first created.
      if ((error as { code?: number }).code === DUPLICATE_KEY) return write();
      throw error;
    }
  }

  async mine(customerId: string, productRef: string): Promise<Review> {
    const product = await this.products.getPublic(productRef);
    const review = await this.repo.findMine(customerId, product.id);
    if (!review) throw new AppError('RESOURCE_NOT_FOUND');
    return review;
  }

  /** Name and slug of each product (any status, so old reviews keep a label); missing products map to nothing. */
  async productRefs(productIds: string[]): Promise<Map<string, ProductRef>> {
    const products = await this.products.findByIds([...new Set(productIds)]);
    return new Map(products.map((p) => [p.id, { name: p.name, slug: p.slug }]));
  }

  async listMine(customerId: string, page: PageRequest) {
    const { items, total } = await this.repo.listMine(customerId, page);
    const refs = await this.productRefs(items.map((r) => r.productId));
    return { items: items.map((review) => ({ review, product: refs.get(review.productId) ?? null })), total };
  }

  /** Visible reviews of a published product, the rating summary and which authors bought it. */
  async listForProduct(productRef: string, filter: { rating?: number }, page: PageRequest, sort: SortSpec[]) {
    const product = await this.products.getPublic(productRef);
    const [{ items, total }, summary] = await Promise.all([this.repo.listVisible(product.id, filter, page, sort), this.repo.summary(product.id)]);
    const verified = await this.orders.deliveredBuyerIds(product.id, [...new Set(items.map((r) => r.customerId))]);
    return { items: items.map((review) => ({ review, verifiedBuyer: verified.has(review.customerId) })), total, summary };
  }

  async listAdmin(filter: AdminReviewFilter, page: PageRequest, sort: SortSpec[]) {
    const { items, total } = await this.repo.listAdmin(filter, page, sort);
    const verified = new Set<string>();
    for (const review of items) {
      if ((await this.orders.deliveredBuyerIds(review.productId, [review.customerId])).size) verified.add(review.id);
    }
    const refs = await this.productRefs(items.map((r) => r.productId));
    return { items: items.map((review) => ({ review, verifiedBuyer: verified.has(review.id), product: refs.get(review.productId) ?? null })), total };
  }

  /** The product label for one review (admin detail and moderation responses). */
  async productRef(review: Review): Promise<ProductRef | null> {
    return (await this.productRefs([review.productId])).get(review.productId) ?? null;
  }

  async get(id: string): Promise<Review> {
    const review = await this.repo.findById(id);
    if (!review) throw new AppError('RESOURCE_NOT_FOUND');
    return review;
  }

  /** Hidden reviews disappear from the product page and from its average and count. */
  async setHidden(id: string, hidden: boolean, reason?: string, now = new Date()): Promise<Review> {
    return this.uow.run(async () => {
      const review = await this.repo.setHidden(id, hidden, reason, now);
      if (!review) throw new AppError('RESOURCE_NOT_FOUND');
      await this.syncRating(review.productId);
      return review;
    });
  }
}
