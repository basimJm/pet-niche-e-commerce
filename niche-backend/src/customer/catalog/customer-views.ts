import type { Category } from '../../categories/domain/category.js';
import type { MediaView } from '../../media/domain/media.js';
import { isDiscountActive, isInStock, salePrice } from '../../products/domain/pricing.js';
import type { Product } from '../../products/domain/product.js';

export type MediaLookup = Map<string, MediaView>;

const pick = (lookup: MediaLookup, ids: string[]) =>
  ids.map((id) => lookup.get(id)).filter((m): m is MediaView => m !== undefined);

/** Every field is listed explicitly so private data (supplier, cost, stock counts) can never leak. */
export function customerProductView(product: Product, media: MediaLookup, now = new Date()) {
  const onSale = isDiscountActive(product.discount, now) && salePrice(product, now) < product.price;
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    categoryId: product.categoryId,
    status: product.status,
    inStock: isInStock(product),
    price: product.price,
    salePrice: salePrice(product, now),
    onSale,
    discount:
      onSale && product.discount
        ? { type: product.discount.type, value: product.discount.value, endsAt: product.discount.endsAt ?? null }
        : null,
    rating: { average: product.ratingAverage, count: product.ratingCount },
    isRecommended: product.isRecommended,
    seo: product.seo,
    images: pick(media, product.mediaIds),
    video: product.videoId ? (media.get(product.videoId) ?? null) : null,
    variants: product.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku ?? null,
      color: variant.color ?? null,
      size: variant.size ?? null,
      inStock: product.status === 'active' && variant.quantity > 0,
      images: pick(media, variant.imageIds),
    })),
    createdAt: product.createdAt,
  };
}

export function customerProductCard(product: Product, media: MediaLookup, now = new Date()) {
  const { id, slug, name, categoryId, inStock, price, salePrice: sale, onSale, rating, images } = customerProductView(
    product,
    media,
    now,
  );
  return { id, slug, name, categoryId, inStock, price, salePrice: sale, onSale, rating, image: images[0] ?? null };
}

export const customerCategoryView = (category: Category, media: MediaLookup) => ({
  id: category.id,
  slug: category.slug,
  name: category.name,
  description: category.description,
  image: category.imageId ? (media.get(category.imageId) ?? null) : null,
});

export const productMediaIds = (products: Product[]) =>
  products.flatMap((p) => [...p.mediaIds, ...p.variants.flatMap((v) => v.imageIds), ...(p.videoId ? [p.videoId] : [])]);
