import { Injectable } from '@nestjs/common';
import { AppError } from '../../shared/domain/app-error.js';
import { FrontendRevalidation } from '../../shared/infrastructure/revalidation/frontend-revalidation.js';
import { emptyPage, PAGE_SLUGS, type Page, type PageInput, type PageSlug } from '../domain/page.js';
import { PageRepository } from './page.repository.js';

@Injectable()
export class PageService {
  constructor(
    private readonly repo: PageRepository,
    private readonly revalidation: FrontendRevalidation,
  ) {}

  /** Every known page in a fixed order, with a blank placeholder for those not written yet. */
  async listAll(): Promise<Page[]> {
    const stored = new Map((await this.repo.all()).map((p) => [p.slug, p]));
    return PAGE_SLUGS.map((slug) => stored.get(slug) ?? emptyPage(slug));
  }

  async get(slug: PageSlug): Promise<Page> {
    return (await this.repo.find(slug)) ?? emptyPage(slug);
  }

  async listPublished(): Promise<Page[]> {
    return (await this.listAll()).filter((p) => p.isPublished);
  }

  async getPublished(slug: string): Promise<Page> {
    const page = PAGE_SLUGS.includes(slug as PageSlug) ? await this.repo.find(slug as PageSlug) : null;
    if (!page?.isPublished) throw new AppError('RESOURCE_NOT_FOUND');
    return page;
  }

  /** Publishing needs text in both languages. */
  async save(slug: PageSlug, input: PageInput): Promise<Page> {
    if (input.isPublished && (!input.title.ar.trim() || !input.title.en.trim() || !input.content.ar.trim() || !input.content.en.trim())) {
      throw new AppError('VALIDATION_FAILED', { details: [{ field: 'content', rule: 'isNotEmpty' }] });
    }
    const page = await this.repo.upsert(slug, input);
    await this.revalidation.requestSafely('pages');
    return page;
  }
}
