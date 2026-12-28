import { Injectable } from '@nestjs/common';
import { MediaService } from '../../media/application/media.service.js';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { AppError } from '../../shared/domain/app-error.js';
import { FrontendRevalidation } from '../../shared/infrastructure/revalidation/frontend-revalidation.js';
import type { Banner, BannerInput } from '../domain/banner.js';
import { BannerRepository } from './banner.repository.js';

const owner = (id: string) => ({ type: 'banner', id }) as const;

@Injectable()
export class BannerService {
  constructor(
    private readonly repo: BannerRepository,
    private readonly media: MediaService,
    private readonly revalidation: FrontendRevalidation,
  ) {}

  list(filter: { isActive?: boolean }, page: PageRequest, sort: SortSpec[]) {
    return this.repo.list(filter, page, sort);
  }

  async get(id: string): Promise<Banner> {
    const banner = await this.repo.find(id);
    if (!banner) throw new AppError('RESOURCE_NOT_FOUND');
    return banner;
  }

  /** The button needs both a label and a link, or neither. */
  private assertCta(label: unknown, link: unknown) {
    if (Boolean(label) !== Boolean(link)) {
      throw new AppError('VALIDATION_FAILED', { details: [{ field: label ? 'ctaLink' : 'ctaLabel', rule: 'isNotEmpty' }] });
    }
  }

  async create(input: BannerInput): Promise<Banner> {
    this.assertCta(input.ctaLabel, input.ctaLink);
    const banner = await this.repo.create(input);
    try {
      await this.media.claim([input.imageId], owner(banner.id), 'image');
    } catch (error) {
      await this.repo.delete(banner.id);
      throw error;
    }
    await this.revalidation.requestSafely('banners');
    return banner;
  }

  async update(id: string, patch: Partial<BannerInput>): Promise<Banner> {
    const current = await this.get(id);
    this.assertCta(patch.ctaLabel === undefined ? current.ctaLabel : patch.ctaLabel, patch.ctaLink === undefined ? current.ctaLink : patch.ctaLink);
    if (patch.imageId && patch.imageId !== current.imageId) await this.media.claim([patch.imageId], owner(id), 'image');
    const updated = await this.repo.update(id, patch);
    if (!updated) throw new AppError('RESOURCE_NOT_FOUND');
    if (patch.imageId && patch.imageId !== current.imageId) await this.media.release([current.imageId], owner(id));
    await this.revalidation.requestSafely('banners');
    return updated;
  }

  async delete(id: string): Promise<void> {
    const banner = await this.get(id);
    await this.repo.delete(id);
    await this.media.release([banner.imageId], owner(id));
    await this.revalidation.requestSafely('banners');
  }
}
