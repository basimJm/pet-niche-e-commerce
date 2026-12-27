export interface RecentSearch {
  id: string;
  query: string;
  searchedAt: Date;
}

export abstract class SearchHistoryRepository {
  /** Adds one to the counter of a normalized term for the UTC day of `now`. */
  abstract incrementTerm(term: string, now: Date): Promise<void>;
  /** Most searched terms on days at or after `since`. */
  abstract popularTerms(limit: number, since: Date): Promise<{ term: string; count: number }[]>;
  /** One entry per customer and term; the oldest entries beyond `keep` are dropped. */
  abstract saveRecent(customerId: string, term: string, display: string, keep: number): Promise<void>;
  abstract listRecent(customerId: string, limit: number): Promise<RecentSearch[]>;
  abstract deleteRecent(customerId: string, id: string): Promise<boolean>;
  abstract clearRecent(customerId: string): Promise<void>;
}
