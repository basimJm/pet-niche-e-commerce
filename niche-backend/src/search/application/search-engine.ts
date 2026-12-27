import type { SearchDocument } from '../domain/search-document.js';

export type SearchSort = 'relevance' | 'price_asc' | 'price_desc' | 'newest';

export interface EngineQuery {
  /** Already normalized text. */
  q: string;
  /** `autocomplete` matches product names by prefix only. */
  mode: 'full' | 'autocomplete';
  categoryId?: string;
  /** Sale price bounds in fils. */
  minPrice?: number;
  maxPrice?: number;
  availability?: 'in_stock' | 'out_of_stock';
  sort: SearchSort;
  page: number;
  perPage: number;
}

export interface EngineResult {
  ids: string[];
  total: number;
}

export interface RebuildSession {
  add(documents: SearchDocument[]): Promise<void>;
  remove(ids: string[]): Promise<void>;
  /** Swaps the new index in and drops the old one. */
  commit(): Promise<void>;
  /** Drops the half-built index; the live one is untouched. */
  abort(): Promise<void>;
}

/**
 * The search backend. Every method throws AppError SEARCH_UNAVAILABLE when the engine
 * cannot be reached, so callers never see vendor errors.
 */
export abstract class SearchEngine {
  abstract upsert(document: SearchDocument): Promise<void>;
  abstract remove(id: string): Promise<void>;
  abstract search(query: EngineQuery): Promise<EngineResult>;
  /** Every indexed document, for comparison against the database. */
  abstract exportAll(): Promise<SearchDocument[]>;
  /** Starts building a fresh index next to the live one; the live one keeps serving until `commit`. */
  abstract beginRebuild(): Promise<RebuildSession>;
  abstract stats(): Promise<{ collection: string; documents: number }>;
}
