import { Injectable } from '@nestjs/common';
import { MediaService } from '../../media/application/media.service.js';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { AppError } from '../../shared/domain/app-error.js';
import { slugify } from '../../shared/domain/slug.js';
import { FrontendRevalidation } from '../../shared/infrastructure/revalidation/frontend-revalidation.js';
import type { Category } from '../domain/category.js';
import { CategoryRepository, type CategoryFilter, type CategoryInput } from './category.repository.js';

export type CategoryDraft = Omit<CategoryInput, 'slug' | 'imageId'> & { slug?: string; imageId?: string | null };

@Injectable()
export class CategoryService {
  constructor(
    private readonly repo: CategoryRepository,
    private readonly media: MediaService,
    private readonly revalidation: FrontendRevalidation,
  ) {}

  list(filter: CategoryFilter, page: PageRequest, sort: SortSpec[]) {
    return this.repo.list(filter, page, sort);
  }

  async get(id: string): Promise<Category> {
    const category = await this.repo.findById(id);
    if (!category) throw new AppError('RESOURCE_NOT_FOUND');
    return category;
  }

  /** Accepts an id or a slug so storefront URLs can use either. */
  async getByIdOrSlug(value: string): Promise<Category> {
    const category = (await this.repo.findBySlug(value)) ?? (await this.repo.findById(value));
    if (!category) throw new AppError('RESOURCE_NOT_FOUND');
    return category;
  }

  async getActive(value: string): Promise<Category> {
    const category = await this.getByIdOrSlug(value);
    if (!category.isActive) throw new AppError('RESOURCE_NOT_FOUND');
    return category;
  }

  /** Active categories exist and can be assigned to products. */
  async exists(id: string): Promise<boolean> {
    return (await this.repo.findById(id)) !== null;
  }

  private async uniqueSlug(name: string, explicit?: string, ownId?: string): Promise<string> {
    if (explicit) {
      const taken = await this.repo.findBySlug(explicit);
      if (taken && taken.id !== ownId) throw new AppError('SLUG_ALREADY_EXISTS');
      return explicit;
    }
    const base = slugify(name) || 'category';
    let candidate = base;
    for (let n = 2; ; n += 1) {
      const taken = await this.repo.findBySlug(candidate);
      if (!taken || taken.id === ownId) return candidate;
      candidate = `${base}-${n}`;
    }
  }

  async create(draft: CategoryDraft): Promise<Category> {
    const slug = await this.uniqueSlug(draft.name.en, draft.slug);
    const category = await this.repo.create({ ...draft, slug, imageId: draft.imageId ?? null });
    if (draft.imageId) {
      try {
        await this.media.claim([draft.imageId], { type: 'category', id: category.id }, 'image');
      } catch (error) {
        await this.repo.delete(category.id);
        throw error;
      }
    }
    await this.revalidation.requestSafely('categories');
    return category;
  }

  async update(id: string, patch: Partial<CategoryDraft>): Promise<Category> {
    const current = await this.get(id);
    const { slug, ...rest } = patch;
    const changes: Partial<CategoryInput> = { ...rest };
    if (slug) changes.slug = await this.uniqueSlug(current.name.en, slug, id);
    const owner = { type: 'category', id } as const;
    if (patch.imageId) await this.media.claim([patch.imageId], owner, 'image');
    const updated = await this.repo.update(id, changes);
    if (!updated) throw new AppError('RESOURCE_NOT_FOUND');
    if (patch.imageId !== undefined && current.imageId && current.imageId !== patch.imageId) {
      await this.media.release([current.imageId], owner);
    }
    await this.revalidation.requestSafely('categories');
    return updated;
  }

  async delete(id: string): Promise<void> {
    const category = await this.get(id);
    if ((await this.repo.countProducts(id)) > 0) throw new AppError('RESOURCE_IN_USE');
    await this.repo.delete(id);
    if (category.imageId) await this.media.release([category.imageId], { type: 'category', id });
    await this.revalidation.requestSafely('categories');
  }
}
