import type { Page } from '@niche/api-client';
import type { Banner, Category, Product, ProductCard } from '../domain/types';

/** What the application needs from the catalog; implemented by the API (or mocks) in infrastructure. */
export interface CatalogGateway {
  banners(): Promise<Banner[]>;
  categories(): Promise<Category[]>;
  bestSellers(): Promise<ProductCard[]>;
  newArrivals(): Promise<ProductCard[]>;
  recommended(): Promise<ProductCard[]>;
  products(query: { categoryId?: string; page?: number }): Promise<Page<ProductCard[]>>;
  product(idOrSlug: string): Promise<Product | null>;
}
