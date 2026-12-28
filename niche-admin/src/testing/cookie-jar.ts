import { vi } from 'vitest';

/** A minimal `document.cookie` for tests that run in the node environment (jsdom cannot post multipart bodies). */
export function stubCookieJar(): void {
  const jar = new Set<string>();
  vi.stubGlobal('document', {
    get cookie() {
      return [...jar].join('; ');
    },
    set cookie(value: string) {
      const [pair = ''] = value.split(';');
      const name = pair.split('=')[0] as string;
      for (const entry of jar) if (entry.split('=')[0] === name) jar.delete(entry);
      if (!value.includes('max-age=0') && pair.split('=')[1]) jar.add(pair);
    },
  });
}
