import type { Banner, Category, ProductCard } from '../domain/types';
import type { CatalogGateway } from './ports';

/** One section of a page: it fails or is empty on its own without breaking the rest. */
export type Section<T> = { status: 'ok'; data: T } | { status: 'empty' } | { status: 'error' };

export interface HomePage {
  banners: Section<Banner[]>;
  categories: Section<Category[]>;
  bestSellers: Section<ProductCard[]>;
  newArrivals: Section<ProductCard[]>;
  recommended: Section<ProductCard[]>;
}

async function section<T>(load: () => Promise<T[]>): Promise<Section<T[]>> {
  try {
    const data = await load();
    return data.length > 0 ? { status: 'ok', data } : { status: 'empty' };
  } catch {
    return { status: 'error' };
  }
}

export async function loadHomePage(catalog: CatalogGateway): Promise<HomePage> {
  const [banners, categories, bestSellers, newArrivals, recommended] = await Promise.all([
    section(() => catalog.banners()),
    section(() => catalog.categories()),
    section(() => catalog.bestSellers()),
    section(() => catalog.newArrivals()),
    section(() => catalog.recommended()),
  ]);
  return { banners, categories, bestSellers, newArrivals, recommended };
}
