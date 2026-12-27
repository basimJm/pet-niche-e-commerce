import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import type { Media, MediaKind, MediaOwner, StoredFile } from '../domain/media.js';

/** Object storage (Cloudflare R2 in production, local disk in development). */
export abstract class ObjectStorage {
  abstract put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Deleting a missing object must succeed. */
  abstract delete(keys: string[]): Promise<void>;
  abstract publicUrl(key: string): string;
}

/** CDN cache invalidation for URLs whose content was replaced or removed. */
export abstract class CdnPurger {
  abstract purge(urls: string[]): Promise<void>;
}

export interface ProcessedImage {
  width: number;
  height: number;
  variants: { name: string; buffer: Buffer; width: number; height: number }[];
}

export abstract class ImageProcessor {
  /** Throws when the bytes cannot be decoded as an image. */
  abstract process(input: Buffer, sizes: { name: string; width: number }[]): Promise<ProcessedImage>;
}

/** Detects the real content type from the bytes. */
export abstract class ContentSniffer {
  abstract detect(input: Buffer): Promise<string | null>;
}

export interface MediaFilter {
  kind?: MediaKind;
  attached?: boolean;
}

export abstract class MediaRepository {
  abstract create(data: Omit<Media, 'id' | 'createdAt' | 'updatedAt'>): Promise<Media>;
  abstract findById(id: string): Promise<Media | null>;
  abstract findMany(ids: string[]): Promise<Media[]>;
  abstract replaceFiles(
    id: string,
    data: { mimeType: string; sizeBytes: number; width?: number; height?: number; files: Record<string, StoredFile> },
  ): Promise<Media | null>;
  abstract delete(id: string): Promise<boolean>;
  /** Atomic: deletes only while nobody owns the media. */
  abstract deleteIfUnowned(id: string): Promise<boolean>;
  abstract list(filter: MediaFilter, page: PageRequest, sort: SortSpec[]): Promise<{ items: Media[]; total: number }>;
  /** Atomically gives the unowned (or already owned by `owner`) media to `owner`; returns how many matched. */
  abstract claim(ids: string[], owner: MediaOwner): Promise<number>;
  abstract release(ids: string[], owner: MediaOwner): Promise<void>;
  /** Unowned media whose last release (or upload) is older than `olderThan`. */
  abstract findOrphans(olderThan: Date, limit: number): Promise<Media[]>;
}
