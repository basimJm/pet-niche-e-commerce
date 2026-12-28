import type { Media } from './types';

export type ImageSize = 'thumb' | 'medium' | 'large';

/** First usable image URL at the requested size, falling back to any available size. */
export function imageUrl(media: Media | null | undefined, size: ImageSize = 'medium'): string | null {
  if (!media || media.kind !== 'image') return null;
  return media.urls[size] ?? Object.values(media.urls)[0] ?? null;
}
