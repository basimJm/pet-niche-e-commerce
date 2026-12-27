import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import type { Category } from '../domain/category.js';

export interface CategoryInput {
  name: Category['name'];
  description: Category['description'];
  slug: string;
  imageId?: string | null;
  sortOrder: number;
  isActive: boolean;
}
export interface CategoryFilter {
  isActive?: boolean;
  search?: string;
}

export abstract class CategoryRepository {
  abstract list(
    filter: CategoryFilter,
    page: PageRequest,
    sort: SortSpec[],
  ): Promise<{ items: Category[]; total: number }>;
  abstract findById(id: string): Promise<Category | null>;
  abstract findBySlug(slug: string): Promise<Category | null>;
  /** Throws AppError SLUG_ALREADY_EXISTS on a duplicate slug. */
  abstract create(input: CategoryInput): Promise<Category>;
  abstract update(id: string, patch: Partial<CategoryInput>): Promise<Category | null>;
  abstract delete(id: string): Promise<boolean>;
  abstract countProducts(categoryId: string): Promise<number>;
}
