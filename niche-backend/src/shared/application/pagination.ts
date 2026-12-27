import { AppError } from '../domain/app-error.js';

export interface PageRequest {
  page: number;
  limit: number;
  skip: number;
}

export interface PageLimits {
  defaultLimit: number;
  maxLimit: number;
}

export interface SortSpec {
  field: string;
  direction: 1 | -1;
}

export function resolvePage(
  query: { page?: number; limit?: number },
  limits: PageLimits,
): PageRequest {
  const page = query.page ?? 1;
  const limit = query.limit ?? limits.defaultLimit;
  if (limit > limits.maxLimit) {
    throw new AppError('VALIDATION_FAILED', {
      details: [
        {
          field: 'limit',
          rule: 'max',
        },
      ],
    });
  }
  return { page, limit, skip: (page - 1) * limit };
}

export function pageMeta(request: PageRequest, total: number) {
  return {
    page: request.page,
    limit: request.limit,
    total,
    totalPages: Math.ceil(total / request.limit),
  };
}

/**
 * Parses `sort=-price,name` against an allow-list mapping public names to
 * stored field names. A leading `-` means descending.
 */
export function parseSort(
  sort: string | undefined,
  allowed: Record<string, string>,
  fallback: SortSpec[],
): SortSpec[] {
  if (!sort) return fallback;
  const specs: SortSpec[] = [];
  for (const raw of sort.split(',').map((s) => s.trim()).filter(Boolean)) {
    const direction = raw.startsWith('-') ? -1 : 1;
    const name = raw.replace(/^[-+]/, '');
    const field = Object.hasOwn(allowed, name) ? allowed[name] : undefined;
    if (!field) {
      throw new AppError('VALIDATION_FAILED', {
        details: [
          {
            field: 'sort',
            rule: 'isIn',
          },
        ],
      });
    }
    specs.push({ field, direction });
  }
  return specs.length ? specs : fallback;
}
