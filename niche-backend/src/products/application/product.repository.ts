import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import type { Discount, Product, ProductStatus, Seo, Variant, VariantColor } from '../domain/product.js';
import type { LocalizedText } from '../../shared/domain/localized-text.js';

export type NewVariant = Omit<Variant, 'id' | 'reserved'>;
export type NewProduct = Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'variants' | 'ratingAverage' | 'ratingCount'> & { variants: NewVariant[] };

/** `null` clears an optional value. */
export interface ProductPatch {
  name?: LocalizedText;
  description?: LocalizedText;
  slug?: string;
  categoryId?: string;
  supplierId?: string | null;
  status?: ProductStatus;
  price?: number;
  supplierCost?: number;
  discount?: Discount | null;
  isRecommended?: boolean;
  seo?: Seo;
  mediaIds?: string[];
  videoId?: string | null;
}

export interface StockLevels {
  before: { available: number; reserved: number };
  after: { available: number; reserved: number };
}

export interface VariantPatch {
  sku?: string | null;
  color?: VariantColor | null;
  size?: string | null;
  quantity?: number;
  imageIds?: string[];
}

export interface ProductFilter {
  statuses?: ProductStatus[];
  categoryId?: string;
  /** Any of these categories (used by recommendations). */
  categoryIds?: string[];
  /** Never return these products. */
  excludeIds?: string[];
  supplierId?: string;
  /** Bounds apply to the sale price at `now`, not the original price. */
  minPrice?: number;
  maxPrice?: number;
  availability?: 'in_stock' | 'out_of_stock';
  isRecommended?: boolean;
  search?: string;
}

export abstract class ProductRepository {
  /** Throws AppError SLUG_ALREADY_EXISTS on a duplicate slug. */
  abstract create(product: NewProduct): Promise<Product>;
  abstract findById(id: string): Promise<Product | null>;
  abstract findBySlug(slug: string): Promise<Product | null>;
  abstract list(
    filter: ProductFilter,
    page: PageRequest,
    sort: SortSpec[],
    now: Date,
  ): Promise<{ items: Product[]; total: number }>;
  abstract update(id: string, patch: ProductPatch): Promise<Product | null>;
  abstract addVariant(id: string, variant: NewVariant): Promise<Product | null>;
  abstract updateVariant(id: string, variantId: string, patch: VariantPatch): Promise<Product | null>;
  abstract removeVariant(id: string, variantId: string): Promise<Product | null>;
  /**
   * Adds `delta` to a variant's available quantity and `reservedDelta` to its reserved quantity in ONE
   * conditional update: a negative change only applies when enough is left, so neither goes below zero.
   * Returns the values before and after, or null when it did not apply.
   */
  abstract adjustVariantStock(id: string, variantId: string, delta: number, reservedDelta?: number): Promise<StockLevels | null>;
  abstract delete(id: string): Promise<boolean>;
  abstract setRating(id: string, average: number, count: number): Promise<Product | null>;
  abstract findByIds(ids: string[]): Promise<Product[]>;
  /** Published products ordered by id, for full reindexing in batches. */
  abstract countPublished(): Promise<number>;
  abstract findPublishedBatch(afterId: string | undefined, limit: number): Promise<Product[]>;
  /** Products whose discount has a start or end date (their sale price changes over time). */
  abstract findIdsWithDatedDiscount(): Promise<string[]>;
  abstract findRelated(categoryId: string, excludeId: string, limit: number): Promise<Product[]>;
}
