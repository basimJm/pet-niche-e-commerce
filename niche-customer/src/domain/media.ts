import type { Media } from './types';

export type ImageSize = 'thumb' | 'medium' | 'large';

/** First usable image URL at the requested size, falling back to any available size. */
export function imageUrl(media: Media | null | undefined, size: ImageSize = 'medium'): string | null {
  if (!media || media.kind !== 'image') return null;
  return media.urls[size] ?? Object.values(media.urls)[0] ?? null;
}

/** Optional second photo shown on hover. The API's variant map is open, so `hover` is used when present (see STATUS "Shared requests"). */
export function hoverImageUrl(media: Media | null | undefined): string | null {
  return media && media.kind === 'image' ? (media.urls.hover ?? null) : null;
}
