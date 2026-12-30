import { describe, expect, it, vi } from 'vitest';
import type { Product } from '../products/domain/product.js';
import { fakeConfig } from '../test-support/fake-config.js';
import { AppError } from '../shared/domain/app-error.js';
import { SearchService } from './application/search.service.js';
import { toSearchDocument } from './domain/search-document.js';
import { normalizeText } from './domain/text.js';

const product = (over: Partial<Product> = {}): Product => ({
  id: 'p1',
  name: { ar: 'حقيبة جلدية', en: 'Leather Bag' },
  description: { ar: 'وصف', en: 'Desc' },
  slug: 'bag',
  categoryId: 'c1',
  supplierId: 's1',
  status: 'active',
  price: 10000,
  supplierCost: 6000,
  discount: { type: 'fixed', value: 1000 },
  isRecommended: false,
  ratingAverage: 4.256,
  ratingCount: 3,
  seo: { title: { ar: '', en: '' }, description: { ar: '', en: '' }, keywords: { ar: ['شنطة'], en: ['Purse'] } },
  mediaIds: [],
  variants: [{ id: 'v', quantity: 2, reserved: 0, imageIds: [] }],
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  ...over,
});

describe('normalizeText', () => {
  it('unifies Arabic letter forms, strips diacritics and maps digits', () => {
    expect(normalizeText('  أَحمد   مدرسة ١٢ ')).toBe('احمد مدرسه 12');
    expect(normalizeText('Leather BAG')).toBe('leather bag');
  });
});

describe('toSearchDocument', () => {
  it('indexes the sale price and stock flag but nothing private', () => {
    const doc = toSearchDocument(product(), new Date('2026-06-01T00:00:00Z'));
    expect(doc.sale_price).toBe(9000);
    expect(doc.in_stock).toBe(true);
    expect(doc.keywords_en).toEqual(['purse']);
    expect(doc).toMatchObject({ rating_avg: 4.26, rating_count: 3 });
    const text = JSON.stringify(doc);
    for (const key of ['supplier', 'Cost', 'quantity', 'variants']) expect(text).not.toContain(key);
  });
});

describe('SearchService', () => {
  const setup = (engineResult = { ids: ['b', 'a', 'gone'], total: 3 }) => {
    const engine = { search: vi.fn().mockResolvedValue(engineResult) };
    const products = {
      getPublicByIds: vi.fn(async (ids: string[]) => ids.filter((i) => i !== 'gone').map((id) => product({ id }))),
    };
    const history = { record: vi.fn() };
    const service = new SearchService(fakeConfig(), engine as never, products as never, history as never);
    return { engine, history, service };
  };
  const request = { q: 'حَقيبة', sort: 'relevance' as const, page: 1, limit: 10 };

  it('normalizes the query, keeps engine order and drops stale ids', async () => {
    const { service, engine } = setup();
    const { items } = await service.search(request);
    expect(engine.search.mock.calls[0]![0].q).toBe('حقيبه');
    expect(items.map((p) => p.id)).toEqual(['b', 'a']);
  });

  it('records history only for page 1 with results', async () => {
    const { service, history } = setup();
    await service.search({ ...request, customerId: 'u1' });
    expect(history.record).toHaveBeenCalledWith('حقيبه', 'حَقيبة', 'u1');
    await service.search({ ...request, page: 2 });
    expect(history.record).toHaveBeenCalledTimes(1);
    const empty = setup({ ids: [], total: 0 });
    await empty.service.search(request);
    expect(empty.history.record).not.toHaveBeenCalled();
  });

  it('rejects too short and too long queries but suggests nothing for short input', async () => {
    const { service, engine } = setup();
    await expect(service.search({ ...request, q: 'a' })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(service.search({ ...request, q: 'x'.repeat(101) })).rejects.toBeInstanceOf(AppError);
    await expect(service.suggest('a')).resolves.toEqual([]);
    expect(engine.search).not.toHaveBeenCalled();
  });

  it('passes SEARCH_UNAVAILABLE through', async () => {
    const { service, engine } = setup();
    engine.search.mockRejectedValue(new AppError('SEARCH_UNAVAILABLE'));
    await expect(service.search(request)).rejects.toMatchObject({ code: 'SEARCH_UNAVAILABLE' });
  });
});
