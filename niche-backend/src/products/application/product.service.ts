import { Inject, Injectable } from '@nestjs/common';
import { CategoryService } from '../../categories/application/category.service.js';
import { MediaService } from '../../media/application/media.service.js';
import { UNIT_OF_WORK, type UnitOfWork } from '../../shared/application/unit-of-work.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { AppError, type ErrorDetail } from '../../shared/domain/app-error.js';
import { slugify } from '../../shared/domain/slug.js';
import { PUBLIC_STATUSES, type Product, type ProductStatus } from '../domain/product.js';
import type { StockActor, StockMovement, StockMovementType } from '../domain/stock-movement.js';
import { discountProblems, publishProblems } from '../domain/rules.js';
import {
  ProductRepository,
  type NewProduct,
  type NewVariant,
  type ProductFilter,
  type ProductPatch,
  type VariantPatch,
} from './product.repository.js';
import { ProductChangeNotifier } from './product-change-notifier.js';
import { StockLedger } from './stock-ledger.js';
import { SupplierDirectory } from './supplier-directory.js';

export type ProductDraft = Omit<NewProduct, 'slug' | 'status'> & { slug?: string; status?: ProductStatus };

const referenceError = (field: string) =>
  new AppError('CATALOG_REFERENCE_INVALID', { details: [{ field, rule: 'isMongoId' }] });
const validationError = (details: ErrorDetail[]) => new AppError('VALIDATION_FAILED', { details });

const isPublishedStatus = (status: ProductStatus) => status === 'active' || status === 'out_of_stock';

@Injectable()
export class ProductService {
  constructor(
    private readonly config: AppConfig,
    private readonly repo: ProductRepository,
    private readonly categories: CategoryService,
    private readonly suppliers: SupplierDirectory,
    private readonly media: MediaService,
    private readonly notifier: ProductChangeNotifier,
    private readonly ledger: StockLedger,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
  ) {}

  /** Runs a write and records the change in the outbox atomically. */
  private changing<T extends Product | null>(id: string | undefined, write: () => Promise<T>): Promise<T> {
    return this.uow.run(async () => {
      const result = await write();
      const productId = id ?? result?.id;
      if (result && productId) await this.notifier.productChanged(productId);
      return result;
    });
  }

  async get(id: string): Promise<Product> {
    const product = await this.repo.findById(id);
    if (!product) throw new AppError('RESOURCE_NOT_FOUND');
    return product;
  }

  list(filter: ProductFilter, page: PageRequest, sort: SortSpec[], now = new Date()) {
    return this.repo.list(filter, page, sort, now);
  }

  /** Storefront list: only active and out_of_stock products. */
  listPublic(filter: ProductFilter, page: PageRequest, sort: SortSpec[], now = new Date()) {
    return this.repo.list({ ...filter, statuses: PUBLIC_STATUSES }, page, sort, now);
  }

  async getPublic(idOrSlug: string): Promise<Product> {
    const product = (await this.repo.findBySlug(idOrSlug)) ?? (await this.repo.findById(idOrSlug));
    if (!product || !PUBLIC_STATUSES.includes(product.status)) throw new AppError('RESOURCE_NOT_FOUND');
    return product;
  }

  /** Published products in the order of `ids`; ids that are missing or no longer published are skipped. */
  async getPublicByIds(ids: string[]): Promise<Product[]> {
    const found = new Map((await this.repo.findByIds(ids)).map((p) => [p.id, p]));
    return ids.flatMap((id) => {
      const product = found.get(id);
      return product && PUBLIC_STATUSES.includes(product.status) ? [product] : [];
    });
  }

  /** Products of any status; unknown ids are skipped. */
  findByIds(ids: string[]): Promise<Product[]> {
    return this.repo.findByIds(ids);
  }

  findById(id: string): Promise<Product | null> {
    return this.repo.findById(id);
  }

  countPublished(): Promise<number> {
    return this.repo.countPublished();
  }

  publishedBatch(afterId: string | undefined, limit: number): Promise<Product[]> {
    return this.repo.findPublishedBatch(afterId, limit);
  }

  idsWithDatedDiscount(): Promise<string[]> {
    return this.repo.findIdsWithDatedDiscount();
  }

  async related(product: Product): Promise<Product[]> {
    return this.repo.findRelated(product.categoryId, product.id, this.config.get('RELATED_PRODUCTS_LIMIT'));
  }

  private async uniqueSlug(name: string, explicit?: string, ownId?: string): Promise<string> {
    if (explicit) {
      const taken = await this.repo.findBySlug(explicit);
      if (taken && taken.id !== ownId) throw new AppError('SLUG_ALREADY_EXISTS');
      return explicit;
    }
    const base = slugify(name) || 'product';
    let candidate = base;
    for (let n = 2; ; n += 1) {
      const taken = await this.repo.findBySlug(candidate);
      if (!taken || taken.id === ownId) return candidate;
      candidate = `${base}-${n}`;
    }
  }

  private async assertReferences(input: { categoryId?: string; supplierId?: string | null }) {
    if (input.categoryId && !(await this.categories.exists(input.categoryId))) throw referenceError('categoryId');
    if (input.supplierId && !(await this.suppliers.exists(input.supplierId))) throw referenceError('supplierId');
  }

  private assertLimits(mediaIds: string[], variants: { imageIds: string[] }[]) {
    const details: ErrorDetail[] = [];
    if (mediaIds.length > this.config.get('MAX_PRODUCT_IMAGES')) details.push({ field: 'mediaIds', rule: 'arrayMaxSize' });
    if (variants.length > this.config.get('MAX_PRODUCT_VARIANTS')) details.push({ field: 'variants', rule: 'arrayMaxSize' });
    if (details.length) throw validationError(details);
    const gallery = new Set(mediaIds);
    if (variants.some((v) => v.imageIds.some((id) => !gallery.has(id)))) throw referenceError('variants.imageIds');
  }

  async create(draft: ProductDraft): Promise<Product> {
    const status = draft.status ?? 'draft';
    const problems = discountProblems(draft.price, draft.discount);
    if (problems.length) throw validationError(problems);
    if (isPublishedStatus(status)) this.assertPublishable(draft);
    this.assertLimits(draft.mediaIds, draft.variants);
    await this.assertReferences(draft);

    const slug = await this.uniqueSlug(draft.name.en, draft.slug);
    const product = await this.changing(undefined, () => this.repo.create({ ...draft, slug, status }));
    try {
      await this.claimMedia(product, [], undefined);
    } catch (error) {
      await this.uow.run(async () => {
        await this.repo.delete(product.id);
        await this.notifier.productChanged(product.id);
      });
      throw error;
    }
    return product;
  }

  private assertPublishable(product: { supplierId?: string; variants: unknown[]; mediaIds: string[]; price: number }) {
    const problems = publishProblems(product);
    if (problems.length) throw new AppError('PRODUCT_INCOMPLETE', { details: problems });
  }

  private owner(id: string) {
    return { type: 'product', id } as const;
  }

  private async claimMedia(product: Product, previousImages: string[], previousVideo: string | undefined) {
    const owner = this.owner(product.id);
    const variantImages = product.variants.flatMap((v) => v.imageIds);
    await this.media.claim([...product.mediaIds, ...variantImages], owner, 'image');
    if (product.videoId) await this.media.claim([product.videoId], owner, 'video');
    const removed = previousImages.filter((id) => !product.mediaIds.includes(id) && !variantImages.includes(id));
    if (previousVideo && previousVideo !== product.videoId) removed.push(previousVideo);
    await this.media.release(removed, owner);
  }

  async update(id: string, patch: ProductPatch & { slug?: string }): Promise<Product> {
    const current = await this.get(id);
    if (patch.status !== undefined) throw new AppError('BAD_REQUEST');
    const price = patch.price ?? current.price;
    const discount = patch.discount === undefined ? current.discount : (patch.discount ?? undefined);
    const problems = discountProblems(price, discount);
    if (problems.length) throw validationError(problems);

    const mediaIds = patch.mediaIds ?? current.mediaIds;
    const supplierId = patch.supplierId === undefined ? current.supplierId : (patch.supplierId ?? undefined);
    if (isPublishedStatus(current.status)) this.assertPublishable({ supplierId, variants: current.variants, mediaIds, price });
    this.assertLimits(mediaIds, current.variants);
    await this.assertReferences({ categoryId: patch.categoryId, supplierId: patch.supplierId });

    const changes: ProductPatch = { ...patch };
    if (patch.slug) changes.slug = await this.uniqueSlug(current.name.en, patch.slug, id);

    // Claim new media first so a rejected claim leaves the product untouched.
    const owner = this.owner(id);
    if (patch.mediaIds) await this.media.claim(patch.mediaIds, owner, 'image');
    if (patch.videoId) await this.media.claim([patch.videoId], owner, 'video');
    const updated = await this.changing(id, () => this.repo.update(id, changes));
    if (!updated) throw new AppError('RESOURCE_NOT_FOUND');
    await this.claimMedia(updated, current.mediaIds, current.videoId);
    return updated;
  }

  async setStatus(id: string, status: ProductStatus): Promise<Product> {
    const current = await this.get(id);
    if (isPublishedStatus(status)) this.assertPublishable(current);
    const updated = await this.changing(id, () => this.repo.update(id, { status }));
    if (!updated) throw new AppError('RESOURCE_NOT_FOUND');
    return updated;
  }

  async addVariant(id: string, variant: NewVariant): Promise<Product> {
    const current = await this.get(id);
    this.assertLimits(current.mediaIds, [...current.variants, variant]);
    const updated = await this.changing(id, () => this.repo.addVariant(id, variant));
    if (!updated) throw new AppError('RESOURCE_NOT_FOUND');
    return updated;
  }

  /** An edit of `quantity` (the available count) is recorded in the stock ledger; reserved is never edited here. */
  async updateVariant(id: string, variantId: string, patch: VariantPatch, actor: StockActor = { type: 'admin' }): Promise<Product> {
    const current = await this.get(id);
    if (!current.variants.some((v) => v.id === variantId)) throw new AppError('RESOURCE_NOT_FOUND');
    if (patch.imageIds) this.assertLimits(current.mediaIds, [{ imageIds: patch.imageIds }]);
    const updated = await this.changing(id, async () => {
      // Read inside the transaction: a concurrent order change makes the update retry, so before/after stay exact.
      const before = patch.quantity === undefined ? undefined : (await this.repo.findById(id))?.variants.find((v) => v.id === variantId);
      const result = await this.repo.updateVariant(id, variantId, patch);
      if (result && before && patch.quantity !== undefined && patch.quantity !== before.quantity) {
        await this.ledger.record([
          {
            type: 'admin_adjust',
            productId: id,
            variantId,
            quantity: Math.abs(patch.quantity - before.quantity),
            availableDelta: patch.quantity - before.quantity,
            reservedDelta: 0,
            availableBefore: before.quantity,
            availableAfter: patch.quantity,
            reservedBefore: before.reserved,
            reservedAfter: before.reserved,
            actor,
            at: new Date(),
          },
        ]);
      }
      return result;
    });
    if (!updated) throw new AppError('RESOURCE_NOT_FOUND');
    return updated;
  }

  async removeVariant(id: string, variantId: string): Promise<Product> {
    const current = await this.get(id);
    const variant = current.variants.find((v) => v.id === variantId);
    if (!variant) throw new AppError('RESOURCE_NOT_FOUND');
    if (variant.reserved > 0) throw new AppError('RESOURCE_IN_USE');
    if (current.variants.length === 1) {
      throw new AppError('PRODUCT_INCOMPLETE', { details: [{ field: 'variants', rule: 'arrayMinSize' }] });
    }
    const updated = await this.changing(id, () => this.repo.removeVariant(id, variantId));
    if (!updated) throw new AppError('RESOURCE_NOT_FOUND');
    return updated;
  }

  /**
   * Changes variant stock for orders and records every change in the stock ledger. Decrements are
   * conditional (`INSUFFICIENT_STOCK` instead of going below zero) for both the available and the
   * reserved count. Each change of the available count queues a search sync, so call it inside the
   * order's transaction.
   */
  async adjustStock(
    changes: { productId: string; variantId: string; delta: number; reservedDelta?: number; type?: StockMovementType; itemId?: string }[],
    context: { orderId?: string; actor: StockActor; reason?: string },
    now = new Date(),
  ): Promise<void> {
    await this.uow.run(async () => {
      const movements: StockMovement[] = [];
      for (const { productId, variantId, delta, reservedDelta = 0, type, itemId } of changes) {
        const levels = await this.repo.adjustVariantStock(productId, variantId, delta, reservedDelta);
        if (!levels) {
          const product = await this.repo.findById(productId);
          const variant = product?.variants.find((v) => v.id === variantId);
          if (!variant) throw new AppError('RESOURCE_NOT_FOUND');
          throw new AppError('INSUFFICIENT_STOCK', { params: { available: variant.quantity } });
        }
        movements.push({
          type: type ?? (delta < 0 ? 'reserve' : 'restock'),
          productId,
          variantId,
          orderId: context.orderId,
          itemId,
          quantity: Math.max(Math.abs(delta), Math.abs(reservedDelta)),
          availableDelta: delta,
          reservedDelta,
          availableBefore: levels.before.available,
          availableAfter: levels.after.available,
          reservedBefore: levels.before.reserved,
          reservedAfter: levels.after.reserved,
          actor: context.actor,
          reason: context.reason,
          at: now,
        });
        if (delta !== 0) await this.notifier.productChanged(productId);
      }
      await this.ledger.record(movements);
    });
  }

  /** Called by the reviews module; the change is queued for search ranking. */
  async setRating(id: string, average: number, count: number): Promise<void> {
    await this.changing(id, () => this.repo.setRating(id, average, count));
  }

  /** Only drafts can be deleted; published products are archived so history stays intact. */
  async delete(id: string): Promise<void> {
    const product = await this.get(id);
    if (product.status !== 'draft') throw new AppError('RESOURCE_IN_USE');
    await this.uow.run(async () => {
      await this.repo.delete(id);
      await this.notifier.productChanged(id);
    });
    await this.media.release(
      [...product.mediaIds, ...product.variants.flatMap((v) => v.imageIds), ...(product.videoId ? [product.videoId] : [])],
      this.owner(id),
    );
  }
}
