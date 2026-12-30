import type { Category } from '../../categories/domain/category.js';
import type { MediaLookup } from '../../customer/catalog/customer-views.js';
import { isDiscountActive, salePrice, totalQuantity } from '../../products/domain/pricing.js';
import type { Product } from '../../products/domain/product.js';

const pick = (lookup: MediaLookup, ids: string[]) =>
  ids.map((id) => lookup.get(id)).filter((m) => m !== undefined);

export function adminProductView(product: Product, media: MediaLookup, now = new Date()) {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    categoryId: product.categoryId,
    supplierId: product.supplierId ?? null,
    status: product.status,
    price: product.price,
    supplierCost: product.supplierCost,
    discount: product.discount
      ? {
          type: product.discount.type,
          value: product.discount.value,
          startsAt: product.discount.startsAt?.toISOString() ?? null,
          endsAt: product.discount.endsAt?.toISOString() ?? null,
        }
      : null,
    discountActive: isDiscountActive(product.discount, now),
    salePrice: salePrice(product, now),
    isRecommended: product.isRecommended,
    seo: product.seo,
    mediaIds: product.mediaIds,
    images: pick(media, product.mediaIds),
    video: product.videoId ? (media.get(product.videoId) ?? null) : null,
    totalQuantity: totalQuantity(product),
    variants: product.variants.map((v) => ({
      id: v.id,
      sku: v.sku ?? null,
      color: v.color ?? null,
      size: v.size ?? null,
      quantity: v.quantity,
      available: v.quantity,
      reserved: v.reserved,
      imageIds: v.imageIds,
    })),
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

export const adminCategoryView = (category: Category, media: MediaLookup) => ({
  id: category.id,
  slug: category.slug,
  name: category.name,
  description: category.description,
  imageId: category.imageId ?? null,
  image: category.imageId ? (media.get(category.imageId) ?? null) : null,
  sortOrder: category.sortOrder,
  isActive: category.isActive,
  createdAt: category.createdAt.toISOString(),
  updatedAt: category.updatedAt.toISOString(),
});
