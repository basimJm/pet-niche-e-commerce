import type { LocalizedText } from '../../shared/domain/localized-text.js';

/** The static pages the store has (business.md section 2). */
export const PAGE_SLUGS = ['contact', 'about', 'faq', 'shipping-policy', 'return-policy', 'privacy', 'terms'] as const;
export type PageSlug = (typeof PAGE_SLUGS)[number];

export interface Page {
  slug: PageSlug;
  title: LocalizedText;
  /** Markdown text in both languages; the API never returns HTML. */
  content: LocalizedText;
  isPublished: boolean;
  /** False for a page the admin has not written yet. */
  exists: boolean;
  updatedAt: Date | null;
}

export type PageInput = Pick<Page, 'title' | 'content' | 'isPublished'>;

export const emptyPage = (slug: PageSlug): Page => ({
  slug,
  title: { ar: '', en: '' },
  content: { ar: '', en: '' },
  isPublished: false,
  exists: false,
  updatedAt: null,
});
