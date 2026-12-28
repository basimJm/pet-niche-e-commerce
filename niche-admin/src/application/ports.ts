import type { AdminComponents, Page } from '@niche/api-client';

type S = AdminComponents['schemas'];

export type Query = Record<string, string | number>;
export type ListResult<T> = Page<T[]>;

/** Everything the screens know about the backend. Paths are relative to the admin API ("/orders"). */
export interface AdminGateway {
  list<T>(path: string, query?: Query): Promise<ListResult<T>>;
  get<T>(path: string, query?: Query): Promise<T>;
  send<T>(method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T>;
  /** Multipart upload (field `file`): new media with POST, replacement with PUT. */
  upload<T>(method: 'POST' | 'PUT', path: string, file: File): Promise<T>;
}

export interface AuthGateway {
  login(email: string, password: string): Promise<S['AdminAuthProfile']>;
  /** Uses the httpOnly refresh cookie; null when there is no valid session. */
  restore(): Promise<S['AdminAuthProfile'] | null>;
  logout(): Promise<void>;
}
