export type MediaKind = 'image' | 'video';
export type MediaOwnerType = 'product' | 'category' | 'banner';

export interface MediaOwner {
  type: MediaOwnerType;
  id: string;
}

export interface StoredFile {
  key: string;
  bytes: number;
}

export interface Media {
  id: string;
  kind: MediaKind;
  mimeType: string;
  /** Size of the uploaded original in bytes. */
  sizeBytes: number;
  width?: number;
  height?: number;
  /** Variant name (`thumb`, `large`, … or `video`) to stored object. */
  files: Record<string, StoredFile>;
  owner?: MediaOwner;
  createdAt: Date;
  updatedAt: Date;
}

/** Content types accepted after sniffing the real bytes (never the client-declared type). */
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm'] as const;

export function kindOfMime(mime: string): MediaKind | null {
  if ((ALLOWED_IMAGE_TYPES as readonly string[]).includes(mime)) return 'image';
  if ((ALLOWED_VIDEO_TYPES as readonly string[]).includes(mime)) return 'video';
  return null;
}

export interface ImageMediaView {
  id: string;
  kind: 'image';
  width: number | null;
  height: number | null;
  urls: Record<string, string>;
}
export interface VideoMediaView {
  id: string;
  kind: 'video';
  url: string;
}
export type MediaView = ImageMediaView | VideoMediaView;
