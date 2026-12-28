import { CatalogHomeService } from './catalog-home.service.js';

const product = (id: string, categoryId = 'c1') => ({ id, categoryId }) as never;

function setup(over: { flagged?: string[]; ordered?: string[]; wished?: string[]; known?: Record<string, string>; fill?: string[] } = {}) {
  const calls = { listPublic: [] as unknown[][], deliveredSince: undefined as Date | undefined };
  const products = {
    listPublic: (filter: { isRecommended?: boolean }, page: { limit: number }) => {
      calls.listPublic.push([filter, page]);
      return Promise.resolve({ items: (filter.isRecommended ? (over.flagged ?? []) : (over.fill ?? [])).map((id) => product(id)) });
    },
    getPublicByIds: (ids: string[]) => Promise.resolve(ids.filter((id) => id in (over.known ?? {})).map((id) => product(id, over.known![id]))),
  };
  const orders = {
    deliveredQuantities: (since: Date) => {
      calls.deliveredSince = since;
      return Promise.resolve([{ productId: 'p1', quantity: 3 }]);
    },
    orderedProductIds: () => Promise.resolve(over.ordered ?? []),
  };
  const service = new CatalogHomeService(
    { get: (key: string) => (key === 'RECOMMENDED_MAX_ITEMS' ? 4 : 10) } as never,
    orders as never,
    products as never,
    { productIds: () => Promise.resolve(over.wished ?? []) } as never,
    { get: () => Promise.resolve(7) } as never,
  );
  return { service, calls };
}

describe('CatalogHomeService', () => {
  it('counts best sellers from the configured number of days back', async () => {
    const { service, calls } = setup({ known: { p1: 'c1' } });
    const now = new Date('2026-05-10T00:00:00Z');
    expect((await service.bestSellers(now)).map((p) => p.id)).toEqual(['p1']);
    expect(calls.deliveredSince).toEqual(new Date('2026-05-03T00:00:00Z'));
  });

  it('gives guests only the flagged products', async () => {
    const { service, calls } = setup({ flagged: ['f1'], ordered: ['o1'], known: { o1: 'c2' }, fill: ['x'] });
    expect((await service.recommended()).map((p) => p.id)).toEqual(['f1']);
    expect(calls.listPublic).toHaveLength(1);
  });

  it('tops up a signed-in customer with products from the categories they ordered or saved', async () => {
    const { service, calls } = setup({ flagged: ['f1'], ordered: ['o1'], wished: ['w1'], known: { o1: 'c2', w1: 'c3' }, fill: ['x1', 'x2'] });
    expect((await service.recommended('cust')).map((p) => p.id)).toEqual(['f1', 'x1', 'x2']);
    expect(calls.listPublic[1]).toEqual([{ categoryIds: ['c2', 'c3'], excludeIds: ['f1'] }, { page: 1, limit: 3, skip: 0 }]);
  });

  it('stays with the flagged products when the customer has no history or the list is already full', async () => {
    expect((await setup({ flagged: ['f1'] }).service.recommended('cust')).map((p) => p.id)).toEqual(['f1']);
    const full = setup({ flagged: ['a', 'b', 'c', 'd'], ordered: ['o1'], known: { o1: 'c2' }, fill: ['x'] });
    expect(await full.service.recommended('cust')).toHaveLength(4);
    expect(full.calls.listPublic).toHaveLength(1);
  });
});
