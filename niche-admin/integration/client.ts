/** A minimal admin API client for the integration tests: Bearer access token plus the httpOnly refresh cookie. */
export const BACKEND_URL = process.env.BACKEND_URL ?? '';
export const API = `${BACKEND_URL.replace(/\/$/, '')}/api/v1/admin`;

export interface Reply<T = any> {
  status: number;
  body: { success: boolean; data: T; meta: Record<string, any>; error?: { code: string; message: string; details?: unknown } } & Record<string, any>;
  headers: Headers;
}

export class AdminApi {
  token = '';
  cookie = '';

  async call<T = any>(method: string, path: string, body?: unknown, init: { auth?: boolean } = {}): Promise<Reply<T>> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (init.auth !== false && this.token) headers.authorization = `Bearer ${this.token}`;
    if (this.cookie) headers.cookie = this.cookie;
    const res = await fetch(`${API}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0] ?? '';
    return { status: res.status, body: (await res.json()) as Reply<T>['body'], headers: res.headers };
  }

  get = <T = any>(path: string) => this.call<T>('GET', path);
  post = <T = any>(path: string, body?: unknown) => this.call<T>('POST', path, body ?? {});
  patch = <T = any>(path: string, body: unknown) => this.call<T>('PATCH', path, body);
  put = <T = any>(path: string, body: unknown) => this.call<T>('PUT', path, body);
  del = <T = any>(path: string) => this.call<T>('DELETE', path);

  async login(): Promise<Reply> {
    const reply = await this.call('POST', '/auth/login', { email: process.env.ADMIN_SEED_EMAIL, password: process.env.ADMIN_SEED_PASSWORD }, { auth: false });
    if (reply.status === 200) this.token = reply.body.data.accessToken;
    return reply;
  }
}
