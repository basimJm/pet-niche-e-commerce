import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../../shared/config/app-config.module.js';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { AppError } from '../../shared/domain/app-error.js';
import {
  kindOfMime,
  type Media,
  type MediaKind,
  type MediaOwner,
  type MediaView,
  type StoredFile,
} from '../domain/media.js';
import {
  CdnPurger,
  ContentSniffer,
  ImageProcessor,
  MediaRepository,
  ObjectStorage,
  type MediaFilter,
} from './ports.js';

const VIDEO_EXTENSIONS: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm' };

interface Prepared {
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  files: Record<string, StoredFile>;
}

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private readonly config: AppConfig,
    private readonly repo: MediaRepository,
    private readonly storage: ObjectStorage,
    private readonly purger: CdnPurger,
    private readonly processor: ImageProcessor,
    private readonly sniffer: ContentSniffer,
  ) {}

  private imageSizes() {
    return this.config
      .get('MEDIA_IMAGE_SIZES')
      .split(',')
      .map((pair) => {
        const [name, width] = pair.split(':');
        return { name: name!, width: Number(width) };
      });
  }

  private newKey(kind: MediaKind, suffix: string) {
    const now = new Date();
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    return `${kind}s/${now.getUTCFullYear()}/${month}/${randomUUID()}-${suffix}`;
  }

  /** Validates by content, optimizes images and uploads everything under brand-new object keys. */
  private async prepare(input: Buffer): Promise<Prepared & { kind: MediaKind }> {
    const mimeType = await this.sniffer.detect(input);
    const kind = mimeType ? kindOfMime(mimeType) : null;
    if (!mimeType || !kind) throw new AppError('UNSUPPORTED_MEDIA_TYPE');
    const limit = this.config.get(kind === 'image' ? 'MEDIA_MAX_IMAGE_BYTES' : 'MEDIA_MAX_VIDEO_BYTES');
    if (input.length > limit) throw new AppError('PAYLOAD_TOO_LARGE', { params: { maxBytes: limit } });

    const uploaded: string[] = [];
    const put = async (key: string, body: Buffer, contentType: string) => {
      try {
        await this.storage.put(key, body, contentType);
      } catch (error) {
        this.logger.error({ err: error, key }, 'storage upload failed');
        await this.storage.delete(uploaded).catch(() => undefined);
        throw new AppError('STORAGE_UNAVAILABLE', { cause: error });
      }
      uploaded.push(key);
    };

    if (kind === 'video') {
      const key = this.newKey('video', `video.${VIDEO_EXTENSIONS[mimeType]}`);
      await put(key, input, mimeType);
      return { kind, mimeType, sizeBytes: input.length, files: { video: { key, bytes: input.length } } };
    }

    let processed;
    try {
      processed = await this.processor.process(input, this.imageSizes());
    } catch (error) {
      throw new AppError('UNSUPPORTED_MEDIA_TYPE', { cause: error });
    }
    const base = this.newKey('image', '');
    const files: Record<string, StoredFile> = {};
    for (const variant of processed.variants) {
      const key = `${base}${variant.name}.webp`;
      await put(key, variant.buffer, 'image/webp');
      files[variant.name] = { key, bytes: variant.buffer.length };
    }
    return { kind, mimeType, sizeBytes: input.length, width: processed.width, height: processed.height, files };
  }

  async upload(input: Buffer): Promise<Media> {
    const { kind, ...prepared } = await this.prepare(input);
    try {
      return await this.repo.create({ kind, ...prepared });
    } catch (error) {
      await this.storage.delete(Object.values(prepared.files).map((f) => f.key)).catch(() => undefined);
      throw error;
    }
  }

  async get(id: string): Promise<Media> {
    const media = await this.repo.findById(id);
    if (!media) throw new AppError('RESOURCE_NOT_FOUND');
    return media;
  }

  list(filter: MediaFilter, page: PageRequest, sort: SortSpec[]) {
    return this.repo.list(filter, page, sort);
  }

  /** Keeps the media ID; uploads under new keys first, then removes and purges the old objects. */
  async replace(id: string, input: Buffer): Promise<Media> {
    const existing = await this.get(id);
    const { kind, ...prepared } = await this.prepare(input);
    if (kind !== existing.kind) {
      await this.storage.delete(Object.values(prepared.files).map((f) => f.key)).catch(() => undefined);
      throw new AppError('UNSUPPORTED_MEDIA_TYPE');
    }
    const updated = await this.repo.replaceFiles(id, prepared).catch(async (error: unknown) => {
      await this.storage.delete(Object.values(prepared.files).map((f) => f.key)).catch(() => undefined);
      throw error;
    });
    if (!updated) {
      await this.storage.delete(Object.values(prepared.files).map((f) => f.key)).catch(() => undefined);
      throw new AppError('RESOURCE_NOT_FOUND');
    }
    await this.removeObjects(existing);
    return updated;
  }

  /** Removes the record, the stored objects and the cached copies. Refuses while a product still uses it. */
  async delete(id: string): Promise<void> {
    const media = await this.get(id);
    if (media.owner) throw new AppError('RESOURCE_IN_USE');
    await this.destroy(media);
  }

  private async destroy(media: Media): Promise<void> {
    await this.removeObjects(media);
    await this.repo.delete(media.id);
  }

  private async removeObjects(media: Media): Promise<void> {
    const keys = Object.values(media.files).map((f) => f.key);
    try {
      await this.storage.delete(keys);
    } catch (error) {
      throw new AppError('STORAGE_UNAVAILABLE', { cause: error });
    }
    try {
      await this.purger.purge(keys.map((key) => this.storage.publicUrl(key)));
    } catch (error) {
      // Old keys are never reused, so a failed purge only delays cache expiry.
      this.logger.warn({ err: error, mediaId: media.id }, 'CDN purge failed');
    }
  }

  /** Marks the media as used by `owner`; every ID must exist, have `kind` and be free. */
  async claim(ids: string[], owner: MediaOwner, kind: MediaKind): Promise<void> {
    const unique = [...new Set(ids)];
    if (!unique.length) return;
    const found = await this.repo.findMany(unique);
    const valid =
      found.length === unique.length &&
      found.every((m) => m.kind === kind && (!m.owner || (m.owner.type === owner.type && m.owner.id === owner.id)));
    if (!valid || (await this.repo.claim(unique, owner)) !== unique.length) {
      throw new AppError('CATALOG_REFERENCE_INVALID', { details: [{ field: 'mediaIds', rule: 'isMongoId' }] });
    }
  }

  async release(ids: string[], owner: MediaOwner): Promise<void> {
    if (ids.length) await this.repo.release([...new Set(ids)], owner);
  }

  async views(ids: string[]): Promise<Map<string, MediaView>> {
    const unique = [...new Set(ids)];
    const found = unique.length ? await this.repo.findMany(unique) : [];
    return new Map(found.map((media) => [media.id, this.toView(media)]));
  }

  toView(media: Media): MediaView {
    if (media.kind === 'video') {
      return { id: media.id, kind: 'video', url: this.storage.publicUrl(media.files.video!.key) };
    }
    return {
      id: media.id,
      kind: 'image',
      width: media.width ?? null,
      height: media.height ?? null,
      urls: Object.fromEntries(
        Object.entries(media.files).map(([name, file]) => [name, this.storage.publicUrl(file.key)]),
      ),
    };
  }

  /** Deletes media nobody has claimed for longer than MEDIA_ORPHAN_TTL_HOURS. Safe to run repeatedly. */
  async cleanupOrphans(now = new Date(), batchSize = 100): Promise<number> {
    const cutoff = new Date(now.getTime() - this.config.get('MEDIA_ORPHAN_TTL_HOURS') * 3_600_000);
    const orphans = await this.repo.findOrphans(cutoff, batchSize);
    let removed = 0;
    for (const media of orphans) {
      try {
        // The atomic check keeps a concurrent claim from losing its file.
        if (!(await this.repo.deleteIfUnowned(media.id))) continue;
        await this.removeObjects(media);
        removed += 1;
      } catch (error) {
        this.logger.warn({ err: error, mediaId: media.id }, 'orphan cleanup failed');
      }
    }
    return removed;
  }
}
