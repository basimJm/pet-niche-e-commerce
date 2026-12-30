import { describe, expect, it, vi } from 'vitest';
import type { Product } from '../products/domain/product.js';
import type { OutboxEvent } from '../shared/application/outbox.js';
import { OutboxDispatcher, OutboxPublishers } from '../shared/infrastructure/outbox/outbox-dispatcher.js';
import { SettingsService } from '../settings/application/settings.service.js';
import { fakeConfig } from '../test-support/fake-config.js';
import { SearchHistoryService } from './application/search-history.service.js';
import { SearchIndexer } from './application/search-indexer.js';
import { SearchReconciler } from './application/search-reconciler.js';
import { toSearchDocument } from './domain/search-document.js';
import { BullDiscountScheduler } from './infrastructure/bull-discount-scheduler.js';

const product = (over: Partial<Product> = {}): Product => ({
  id: 'p1',
  name: { ar: 'حقيبة', en: 'Bag' },
  description: { ar: 'وصف', en: 'Desc' },
  slug: 'bag',
  categoryId: 'c1',
  status: 'active',
  price: 10000,
  supplierCost: 6000,
  isRecommended: false,
  ratingAverage: 0,
  ratingCount: 0,
  seo: { title: { ar: '', en: '' }, description: { ar: '', en: '' }, keywords: { ar: [], en: [] } },
  mediaIds: [],
  variants: [{ id: 'v', quantity: 2, reserved: 0, imageIds: [] }],
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  ...over,
});

const event = (id: string, aggregateId = 'p1'): OutboxEvent => ({ id, type: 'product.changed', aggregateId, payload: {}, createdAt: new Date(), attempts: 1 });

describe('SearchIndexer.sync', () => {
  const setup = (reads: (Product | null)[]) => {
    const engine = { upsert: vi.fn(), remove: vi.fn() };
    const findById = vi.fn();
    for (const r of reads) findById.mockResolvedValueOnce(r);
    findById.mockResolvedValue(reads.at(-1));
    const discounts = { schedule: vi.fn(), clear: vi.fn() };
    const indexer = new SearchIndexer(fakeConfig(), engine as never, { findById } as never, {} as never, discounts as never);
    return { engine, discounts, indexer };
  };

  it('indexes published products, removes drafts and deleted ones, and plans discount jobs', async () => {
    const a = setup([product(), product()]);
    await expect(a.indexer.sync('p1')).resolves.toBe('indexed');
    expect(a.discounts.schedule).toHaveBeenCalledOnce();
    const b = setup([product({ status: 'draft' }), product({ status: 'draft' })]);
    await expect(b.indexer.sync('p1')).resolves.toBe('removed');
    expect(b.engine.remove).toHaveBeenCalledWith('p1');
    const c = setup([null, null]);
    await expect(c.indexer.sync('p1')).resolves.toBe('removed');
    expect(c.discounts.clear).toHaveBeenCalledWith('p1');
  });

  it('writes again when the product changed during the write, so a stale write never wins', async () => {
    const { engine, indexer } = setup([product({ price: 10000 }), product({ price: 12000 }), product({ price: 12000 }), product({ price: 12000 })]);
    await indexer.sync('p1');
    expect(engine.upsert).toHaveBeenCalledTimes(2);
    expect(engine.upsert.mock.calls.at(-1)![0].sale_price).toBe(12000);
  });
});

describe('SearchIndexer.reindexAll', () => {
  it('replays changes made during the build into the new index and again through the live one', async () => {
    const original = product({ id: 'a', price: 1000 });
    const edited = product({ id: 'a', price: 5000 });
    const created = product({ id: 'b', price: 2000 });
    const store = new Map<string, Product>([['a', original]]);
    const batchesServed: Product[][] = [[original]];
    const rebuilt = new Map<string, number>();
    const live: string[] = [];
    const session = {
      add: vi.fn(async (docs: { id: string; sale_price: number }[]) => docs.forEach((d) => rebuilt.set(d.id, d.sale_price))),
      remove: vi.fn(),
      commit: vi.fn(async () => live.push('swapped')),
      abort: vi.fn(),
    };
    const engine = { beginRebuild: vi.fn().mockResolvedValue(session), upsert: vi.fn(), remove: vi.fn() };
    const products = {
      publishedBatch: vi.fn(async (after?: string) => {
        if (after) return [];
        // Edits arrive while the first batch is being read.
        store.set('a', edited);
        store.set('b', created);
        return batchesServed[0]!;
      }),
      findById: vi.fn(async (id: string) => store.get(id) ?? null),
    };
    const outbox = { aggregatesChangedSince: vi.fn().mockResolvedValue(['a', 'b']) };
    const indexer = new SearchIndexer(fakeConfig(), engine as never, products as never, outbox as never, { schedule: vi.fn(), clear: vi.fn() } as never);

    await indexer.reindexAll();

    expect(rebuilt.get('a')).toBe(5000);
    expect(rebuilt.get('b')).toBe(2000);
    expect(session.commit).toHaveBeenCalledOnce();
    expect(engine.upsert).toHaveBeenCalledWith(expect.objectContaining({ id: 'b', sale_price: 2000 }));
  });

  it('drops the half-built index when the build fails', async () => {
    const session = { add: vi.fn().mockRejectedValue(new Error('boom')), remove: vi.fn(), commit: vi.fn(), abort: vi.fn() };
    const products = { publishedBatch: vi.fn().mockResolvedValueOnce([product()]) };
    const indexer = new SearchIndexer(fakeConfig(), { beginRebuild: async () => session } as never, products as never, {} as never, {} as never);
    await expect(indexer.reindexAll()).rejects.toThrow('boom');
    expect(session.abort).toHaveBeenCalledOnce();
    expect(session.commit).not.toHaveBeenCalled();
  });
});

describe('SearchReconciler', () => {
  it('finds missing, outdated and extra documents and repairs each through sync', async () => {
    const now = new Date('2026-06-01T00:00:00Z');
    const a = product({ id: 'a' });
    const b = product({ id: 'b' });
    const c = product({ id: 'c' });
    const indexed = [toSearchDocument(a, now), { ...toSearchDocument(b, now), sale_price: 1 }, { ...toSearchDocument(product({ id: 'x' }), now) }];
    const engine = { exportAll: vi.fn().mockResolvedValue(indexed) };
    const products = {
      publishedBatch: vi.fn().mockResolvedValueOnce([a, b, c]).mockResolvedValue([]),
      idsWithDatedDiscount: vi.fn().mockResolvedValue([]),
    };
    const indexer = { sync: vi.fn() };
    const redis = { set: vi.fn().mockResolvedValue('OK'), get: vi.fn() };
    const reconciler = new SearchReconciler(fakeConfig(), engine as never, products as never, indexer as never, redis as never);

    const result = await reconciler.reconcile(now);

    expect(result).toMatchObject({ missing: 1, outdated: 1, extra: 1, fixed: 3 });
    expect(indexer.sync.mock.calls.map((c) => c[0]).sort((x, y) => String(x).localeCompare(String(y)))).toEqual(['b', 'c', 'x']);
    expect(redis.set).toHaveBeenCalledWith('search:reconcile:last', expect.stringContaining('"fixed":3'));
  });
});

describe('OutboxDispatcher', () => {
  const setup = (publish: () => Promise<string[]>) => {
    const outbox = {
      requeueStuck: vi.fn().mockResolvedValue(0),
      claimPending: vi.fn().mockResolvedValue([event('e1'), event('e2')]),
      markDispatched: vi.fn(),
      release: vi.fn(),
      purgeProcessed: vi.fn(),
    };
    const publishers = new OutboxPublishers();
    publishers.register({ types: ['product.changed'], publish: () => publish() } as never);
    return { outbox, dispatcher: new OutboxDispatcher(fakeConfig(), outbox as never, publishers) };
  };

  it('keeps events pending for a later retry when the queue (Redis) is down', async () => {
    const { outbox, dispatcher } = setup(() => Promise.reject(new Error('redis down')));
    await dispatcher.tick();
    expect(outbox.markDispatched).toHaveBeenCalledWith([], expect.any(Date));
    expect(outbox.release).toHaveBeenCalledWith(['e1', 'e2'], expect.any(Date));
  });

  it('marks events dispatched once the queue accepted them', async () => {
    const { outbox, dispatcher } = setup(() => Promise.resolve(['e1', 'e2']));
    await dispatcher.tick();
    expect(outbox.markDispatched).toHaveBeenCalledWith(['e1', 'e2'], expect.any(Date));
    expect(outbox.release).not.toHaveBeenCalled();
  });

  it('re-queues stuck dispatched and failed events on every round', async () => {
    const { outbox, dispatcher } = setup(() => Promise.resolve([]));
    await dispatcher.tick(new Date('2026-06-01T00:10:00Z'));
    const [staleBefore, failedBefore] = outbox.requeueStuck.mock.calls[0] as Date[];
    expect(staleBefore!.toISOString()).toBe('2026-06-01T00:05:00.000Z');
    expect(failedBefore!.getTime()).toBeLessThan(new Date('2026-06-01T00:10:00Z').getTime());
  });
});

describe('BullDiscountScheduler', () => {
  const setup = () => {
    const removed: string[] = [];
    const queue = {
      add: vi.fn(),
      getJob: vi.fn(async (id: string) => ({ remove: async () => void removed.push(id) })),
    };
    return { queue, removed, scheduler: new BullDiscountScheduler(fakeConfig({ SEARCH_DISCOUNT_JOB_BUFFER_MS: '1000' }), queue as never) };
  };
  const now = new Date('2026-06-01T00:00:00Z');

  it('delays jobs to the start and end of the discount plus the buffer, skipping past dates', async () => {
    const { queue, scheduler } = setup();
    const discount = { type: 'fixed' as const, value: 100, startsAt: new Date(now.getTime() + 60_000), endsAt: new Date(now.getTime() + 120_000) };
    await scheduler.schedule(product({ discount }), now);
    expect(queue.add.mock.calls.map((c) => [c[2].jobId, c[2].delay])).toEqual([
      ['discount-start-p1', 61_000],
      ['discount-end-p1', 121_000],
    ]);
    queue.add.mockClear();
    await scheduler.schedule(product({ discount: { ...discount, startsAt: new Date(now.getTime() - 1000) } }), now);
    expect(queue.add).toHaveBeenCalledOnce();
  });

  it('replaces earlier jobs when the dates change', async () => {
    const { removed, scheduler } = setup();
    await scheduler.schedule(product(), now);
    expect(removed).toEqual(['discount-start-p1', 'discount-end-p1']);
  });
});

describe('popular searches window', () => {
  it('asks for days inside the configured rolling window (UTC) and returns terms in order', async () => {
    const repo = { popularTerms: vi.fn().mockResolvedValue([{ term: 'bag', count: 3 }, { term: 'belt', count: 1 }]) };
    const get = vi.fn().mockResolvedValue(30);
    const settings = { get } as unknown as SettingsService;
    const service = new SearchHistoryService(fakeConfig(), repo as never, settings);
    await expect(service.popular(new Date('2026-06-30T15:00:00Z'))).resolves.toEqual(['bag', 'belt']);
    expect(get).toHaveBeenCalledWith('search.popularWindowDays');
    expect(repo.popularTerms.mock.calls[0]![1].toISOString()).toBe('2026-06-01T00:00:00.000Z');
  });
});

describe('SettingsService', () => {
  const repo = () => {
    const rows = new Map<string, { key: string; value: number; updatedAt: Date }>();
    return {
      find: async (key: string) => rows.get(key) ?? null,
      findAll: async () => [...rows.values()],
      save: async (key: string, value: number) => void rows.set(key, { key, value, updatedAt: new Date() }),
    };
  };

  it('falls back to the env default, lets the database override it and validates updates', async () => {
    const service = new SettingsService(fakeConfig({ CART_MAX_ITEM_QUANTITY: '7' }), repo() as never);
    await expect(service.get('cart.maxItemQuantity')).resolves.toBe(7);
    await service.update('cart.maxItemQuantity', 3, 'admin1');
    await expect(service.get('cart.maxItemQuantity')).resolves.toBe(3);
    await expect(service.update('cart.maxItemQuantity', 0, 'a')).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(service.update('nope', 1, 'a')).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
  });
});
