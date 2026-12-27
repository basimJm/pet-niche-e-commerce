import type { Page, PageInput, PageSlug } from '../domain/page.js';

export abstract class PageRepository {
  abstract all(): Promise<Page[]>;
  abstract find(slug: PageSlug): Promise<Page | null>;
  abstract upsert(slug: PageSlug, input: PageInput): Promise<Page>;
}
