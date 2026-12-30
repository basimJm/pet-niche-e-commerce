import type { LocalizedText } from '../../shared/domain/localized-text.js';

export const PRODUCT_STATUSES = ['draft', 'active', 'out_of_stock', 'archived'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

/** Statuses a customer may see. */
export const PUBLIC_STATUSES: ProductStatus[] = ['active', 'out_of_stock'];

export type DiscountType = 'percentage' | 'fixed';

export interface Discount {
  type: DiscountType;
  /** Percentage (1-99) or a fixed amount in fils. */
  value: number;
  startsAt?: Date;
  endsAt?: Date;
}

export interface VariantColor {
  name: LocalizedText;
  hex?: string;
}

export interface Variant {
  id: string;
  sku?: string;
  color?: VariantColor;
  size?: string;
  /** Available to sell. Stored as `quantity` (published field name); the admin API also calls it `available`. */
  quantity: number;
  /** Held for confirmed orders that are not delivered yet. Never offered for sale. */
  reserved: number;
  /** Gallery images shown when this variant is selected. */
  imageIds: string[];
}

export interface Seo {
  title: LocalizedText;
  description: LocalizedText;
  keywords: { ar: string[]; en: string[] };
}

export interface Product {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  slug: string;
  categoryId: string;
  /** Exactly one supplier per product; required before publishing. */
  supplierId?: string;
  status: ProductStatus;
  /** Original price in fils. */
  price: number;
  /** Private: what the store pays the supplier, in fils. */
  supplierCost: number;
  discount?: Discount;
  isRecommended: boolean;
  /** Average of visible reviews (0 when none) and how many there are. */
  ratingAverage: number;
  ratingCount: number;
  seo: Seo;
  mediaIds: string[];
  videoId?: string;
  variants: Variant[];
  createdAt: Date;
  updatedAt: Date;
}
