import { isInStock, salePrice } from '../../products/domain/pricing.js';
import { PUBLIC_STATUSES, type Product } from '../../products/domain/product.js';
import { normalizeText } from './text.js';

/** What Typesense stores. Only searchable and filterable fields; nothing private (no supplier, cost or stock counts). */
export interface SearchDocument {
  id: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  keywords_ar: string[];
  keywords_en: string[];
  category_id: string;
  sale_price: number;
  in_stock: boolean;
  is_recommended: boolean;
  rating_avg: number;
  rating_count: number;
  created_at: number;
}

/** Only active and out-of-stock products are searchable. */
export const isIndexable = (product: Pick<Product, 'status'>) => PUBLIC_STATUSES.includes(product.status);

/** Order-independent comparison used to detect stale index entries. */
export const documentFingerprint = (doc: SearchDocument): string =>
  JSON.stringify(Object.entries(doc).sort(([a], [b]) => a.localeCompare(b)));

export function toSearchDocument(product: Product, now = new Date()): SearchDocument {
  return {
    id: product.id,
    name_ar: normalizeText(product.name.ar),
    name_en: normalizeText(product.name.en),
    description_ar: normalizeText(product.description.ar),
    description_en: normalizeText(product.description.en),
    keywords_ar: product.seo.keywords.ar.map(normalizeText).filter(Boolean),
    keywords_en: product.seo.keywords.en.map(normalizeText).filter(Boolean),
    category_id: product.categoryId,
    sale_price: salePrice(product, now),
    in_stock: isInStock(product),
    is_recommended: product.isRecommended,
    rating_avg: Math.round(product.ratingAverage * 100) / 100,
    rating_count: product.ratingCount,
    created_at: Math.floor(product.createdAt.getTime() / 1000),
  };
}
