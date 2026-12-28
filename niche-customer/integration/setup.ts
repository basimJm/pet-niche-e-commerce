import { afterEach } from 'vitest';

/** Node has no cookie jar: keep the refresh cookie the backend sets so session restore works like in a browser. */
const jar = new Map<string, string>();
const realFetch = globalThis.fetch;

export const forgetCookies = () => jar.clear();

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  if (jar.size > 0) request.headers.set('cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
  const response = await realFetch(request);
  for (const line of response.headers.getSetCookie()) {
    const [pair = '', ...attributes] = line.split(';');
    const [name = '', ...value] = pair.split('=');
    const expired = attributes.some((a) => /^\s*max-age=0\s*$/i.test(a)) || value.join('=') === '';
    if (expired) jar.delete(name.trim());
    else jar.set(name.trim(), value.join('='));
  }
  return response;
};

afterEach(forgetCookies);
