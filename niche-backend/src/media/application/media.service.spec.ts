import { describe, expect, it } from 'vitest';
import { AppError } from '../../shared/domain/app-error.js';
import { fakeConfig } from '../../test-support/fake-config.js';
import type { Media, MediaOwner } from '../domain/media.js';
import { MediaService } from './media.service.js';
import {
  CdnPurger,
  ContentSniffer,
  ImageProcessor,
  MediaRepository,
  ObjectStorage,
} from './ports.js';

class MemoryStorage extends ObjectStorage {
  objects = new Map<string, Buffer>();
  failPutAfter = Infinity;
  failDelete = false;
  async put(key: string, body: Buffer) {
    if (this.objects.size >= this.failPutAfter) throw new Error('R2 down');
    this.objects.set(key, body);
  }
  async delete(keys: string[]) {
    if (this.failDelete) throw new Error('R2 down');
    keys.forEach((k) => this.objects.delete(k));
  }
  publicUrl(key: string) {
    return `https://cdn.test/${key}`;
  }
}

class RecordingPurger extends CdnPurger {
  purged: string[] = [];
  fail = false;
  async purge(urls: string[]) {
    if (this.fail) throw new Error('cloudflare down');
    this.purged.push(...urls);
  }
}

class FakeProcessor extends ImageProcessor {
  async process(input: Buffer, sizes: { name: string; width: number }[]) {
    if (input.toString() === 'corrupt-png') throw new Error('bad image');
    return {
      width: 2000,
      height: 1000,
      variants: sizes.map((s) => ({ name: s.name, buffer: Buffer.from(`webp-${s.name}`), width: s.width, height: s.width / 2 })),
    };
  }
}

/** Treats the first token of the buffer as its real content type. */
class FakeSniffer extends ContentSniffer {
  async detect(input: Buffer) {
    const head = input.toString().split(':')[0]!;
    return head.includes('/') ? head : null;
  }
}

class MemoryRepo extends MediaRepository {
  rows = new Map<string, Media & { unownedSince: Date | null }>();
  private seq = 0;
  async create(data: Omit<Media, 'id' | 'createdAt' | 'updatedAt'>) {
    const id = `m${++this.seq}`;
    const row = { ...data, id, createdAt: new Date(), updatedAt: new Date(), unownedSince: new Date() };
    this.rows.set(id, row);
    return row;
  }
  async findById(id: string) { return this.rows.get(id) ?? null; }
  async findMany(ids: string[]) { return ids.flatMap((id) => this.rows.get(id) ?? []); }
  async replaceFiles(id: string, data: Parameters<MediaRepository['replaceFiles']>[1]) {
    const row = this.rows.get(id);
    if (!row) return null;
    const next = { ...row, ...data };
    this.rows.set(id, next);
    return next;
  }
  async delete(id: string) { return this.rows.delete(id); }
  async deleteIfUnowned(id: string) {
    const row = this.rows.get(id);
    return row && !row.owner ? this.rows.delete(id) : false;
  }
  async list() { return { items: [...this.rows.values()], total: this.rows.size }; }
  async claim(ids: string[], owner: MediaOwner) {
    let n = 0;
    for (const id of ids) {
      const row = this.rows.get(id);
      if (row && (!row.owner || (row.owner.type === owner.type && row.owner.id === owner.id))) {
        row.owner = owner;
        row.unownedSince = null;
        n += 1;
      }
    }
    return n;
  }
  async release(ids: string[], owner: MediaOwner) {
    for (const id of ids) {
      const row = this.rows.get(id);
      if (row?.owner?.id === owner.id && row.owner.type === owner.type) {
        row.owner = undefined;
        row.unownedSince = new Date();
      }
    }
  }
  async findOrphans(olderThan: Date, limit: number) {
    return [...this.rows.values()].filter((r) => !r.owner && r.unownedSince && r.unownedSince < olderThan).slice(0, limit);
  }
}

function setup(env: Record<string, string> = {}) {
  const storage = new MemoryStorage();
  const purger = new RecordingPurger();
  const repo = new MemoryRepo();
  const service = new MediaService(fakeConfig(env), repo, storage, purger, new FakeProcessor(), new FakeSniffer());
  return { storage, purger, repo, service };
}

const png = (tag = 'a') => Buffer.from(`image/png:${tag}`);
const owner = { type: 'product', id: 'p1' } as const;

describe('MediaService', () => {
  it('stores optimized sizes for an image and returns stable public URLs', async () => {
    const { service, storage } = setup();
    const media = await service.upload(png());
    expect(Object.keys(media.files)).toEqual(['thumb', 'medium', 'large']);
    expect(storage.objects.size).toBe(3);
    const view = service.toView(media);
    expect(view).toMatchObject({ kind: 'image', width: 2000 });
    expect((view as { urls: Record<string, string> }).urls.thumb).toMatch(/^https:\/\/cdn\.test\/images\/\d{4}\/\d{2}\/.+thumb\.webp$/);
  });

  it('accepts a product video as-is', async () => {
    const { service, storage } = setup();
    const media = await service.upload(Buffer.from('video/mp4:clip'));
    expect(media.kind).toBe('video');
    expect([...storage.objects.keys()][0]).toMatch(/\.mp4$/);
  });

  it('rejects by real content, not by claimed type', async () => {
    const { service, storage } = setup();
    await expect(service.upload(Buffer.from('application/pdf:x'))).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE' });
    await expect(service.upload(Buffer.from('plain text'))).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE' });
    await expect(service.upload(Buffer.from('corrupt-png'))).rejects.toBeInstanceOf(AppError);
    expect(storage.objects.size).toBe(0);
  });

  it('enforces the size limits from env', async () => {
    const { service } = setup({ MEDIA_MAX_IMAGE_BYTES: '20' });
    await expect(service.upload(Buffer.from('image/png:' + 'x'.repeat(50)))).rejects.toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
    await expect(service.upload(png())).resolves.toBeDefined();
  });

  it('cleans up partial uploads and reports storage as unavailable', async () => {
    const { service, storage, repo } = setup();
    storage.failPutAfter = 1;
    await expect(service.upload(png())).rejects.toMatchObject({ code: 'STORAGE_UNAVAILABLE' });
    expect(storage.objects.size).toBe(0);
    expect(repo.rows.size).toBe(0);
  });

  it('replace keeps the ID, writes NEW keys, then deletes and purges the old objects', async () => {
    const { service, storage, purger } = setup();
    const original = await service.upload(png('one'));
    const oldKeys = Object.values(original.files).map((f) => f.key);
    const replaced = await service.replace(original.id, png('two'));
    const newKeys = Object.values(replaced.files).map((f) => f.key);
    expect(replaced.id).toBe(original.id);
    expect(newKeys.some((k) => oldKeys.includes(k))).toBe(false);
    expect([...storage.objects.keys()].sort()).toEqual([...newKeys].sort());
    expect(purger.purged.sort()).toEqual(oldKeys.map((k) => `https://cdn.test/${k}`).sort());
  });

  it('replace refuses a different kind and leaves the original untouched', async () => {
    const { service, storage } = setup();
    const image = await service.upload(png());
    const before = storage.objects.size;
    await expect(service.replace(image.id, Buffer.from('video/mp4:v'))).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE' });
    expect(storage.objects.size).toBe(before);
  });

  it('delete removes record, objects and cached copies', async () => {
    const { service, storage, purger, repo } = setup();
    const media = await service.upload(png());
    await service.delete(media.id);
    expect(repo.rows.size).toBe(0);
    expect(storage.objects.size).toBe(0);
    expect(purger.purged).toHaveLength(3);
  });

  it('delete is refused while attached and succeeds after release', async () => {
    const { service } = setup();
    const media = await service.upload(png());
    await service.claim([media.id], owner, 'image');
    await expect(service.delete(media.id)).rejects.toMatchObject({ code: 'RESOURCE_IN_USE' });
    await service.release([media.id], owner);
    await expect(service.delete(media.id)).resolves.toBeUndefined();
  });

  it('a failed CDN purge does not fail the delete', async () => {
    const { service, purger, repo } = setup();
    purger.fail = true;
    const media = await service.upload(png());
    await service.delete(media.id);
    expect(repo.rows.size).toBe(0);
  });

  it('keeps the record when R2 deletion fails so the delete can be retried', async () => {
    const { service, storage, repo } = setup();
    const media = await service.upload(png());
    storage.failDelete = true;
    await expect(service.delete(media.id)).rejects.toMatchObject({ code: 'STORAGE_UNAVAILABLE' });
    expect(repo.rows.size).toBe(1);
  });

  it('claim rejects unknown, wrong-kind and foreign-owned media', async () => {
    const { service } = setup();
    const image = await service.upload(png());
    const video = await service.upload(Buffer.from('video/webm:v'));
    await expect(service.claim(['nope'], owner, 'image')).rejects.toMatchObject({ code: 'CATALOG_REFERENCE_INVALID' });
    await expect(service.claim([video.id], owner, 'image')).rejects.toMatchObject({ code: 'CATALOG_REFERENCE_INVALID' });
    await service.claim([image.id], owner, 'image');
    await expect(service.claim([image.id], { type: 'product', id: 'p2' }, 'image')).rejects.toMatchObject({
      code: 'CATALOG_REFERENCE_INVALID',
    });
    await expect(service.claim([image.id], owner, 'image')).resolves.toBeUndefined();
  });

  it('removes only unclaimed media older than the TTL', async () => {
    const { service, repo, storage } = setup({ MEDIA_ORPHAN_TTL_HOURS: '24' });
    const orphan = await service.upload(png('o'));
    const used = await service.upload(png('u'));
    const fresh = await service.upload(png('f'));
    await service.claim([used.id], owner, 'image');
    repo.rows.get(orphan.id)!.unownedSince = new Date(Date.now() - 25 * 3_600_000);
    repo.rows.get(used.id)!.unownedSince = new Date(Date.now() - 25 * 3_600_000);

    expect(await service.cleanupOrphans()).toBe(1);
    expect([...repo.rows.keys()].sort()).toEqual([fresh.id, used.id].sort());
    expect(storage.objects.size).toBe(6);
  });
});
