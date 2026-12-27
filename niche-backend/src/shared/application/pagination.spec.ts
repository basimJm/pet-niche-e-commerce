import { AppError } from '../domain/app-error.js';
import { pageMeta, parseSort, resolvePage } from './pagination.js';

const limits = { defaultLimit: 20, maxLimit: 100 };

describe('resolvePage', () => {
  it('uses defaults and computes skip', () => {
    expect(resolvePage({}, limits)).toEqual({ page: 1, limit: 20, skip: 0 });
    expect(resolvePage({ page: 3, limit: 10 }, limits)).toEqual({ page: 3, limit: 10, skip: 20 });
  });

  it('rejects a limit above the configured maximum', () => {
    expect(() => resolvePage({ limit: 101 }, limits)).toThrow(AppError);
    expect(resolvePage({ limit: 100 }, limits).limit).toBe(100);
  });
});

describe('pageMeta', () => {
  it('rounds total pages up', () => {
    expect(pageMeta({ page: 1, limit: 20, skip: 0 }, 41)).toEqual({
      page: 1, limit: 20, total: 41, totalPages: 3,
    });
    expect(pageMeta({ page: 1, limit: 20, skip: 0 }, 0).totalPages).toBe(0);
  });
});

describe('parseSort', () => {
  const allowed = { price: 'salePrice', name: 'name.en' };
  const fallback = [{ field: 'createdAt', direction: -1 as const }];

  it('maps public names to stored fields with direction', () => {
    expect(parseSort('-price,name', allowed, fallback)).toEqual([
      { field: 'salePrice', direction: -1 },
      { field: 'name.en', direction: 1 },
    ]);
  });

  it('falls back when empty and rejects fields outside the allow-list', () => {
    expect(parseSort(undefined, allowed, fallback)).toBe(fallback);
    expect(() => parseSort('supplierCost', allowed, fallback)).toThrow(AppError);
    expect(() => parseSort('constructor', allowed, fallback)).toThrow(AppError);
  });
});
