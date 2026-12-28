export interface MediaLike {
  id: string;
  kind: 'image' | 'video';
  urls?: Record<string, string>;
  url?: string;
}

/** Smallest usable picture of a media item for lists and grids; null when it has none. */
export const thumbUrl = (media: MediaLike | null | undefined): string | null => {
  if (!media) return null;
  return media.kind === 'image' ? (media.urls?.thumb ?? null) : null;
};
