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

/**
 * Page text is Markdown that frontends render. Raw HTML tags and script-like link targets are refused
 * so stored content cannot carry scripts even if a frontend renders it without sanitizing.
 */
export function isSafeMarkdown(text: string): boolean {
  const rawHtml = /<\s*[a-zA-Z/!?](?![a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^\s>]*>)/;
  const scriptScheme = /(?:^|[\s(<[\]"'=:])(?:j\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t|v\s*b\s*s\s*c\s*r\s*i\s*p\s*t|data)\s*:/i;
  return !rawHtml.test(text) && !scriptScheme.test(text);
}
