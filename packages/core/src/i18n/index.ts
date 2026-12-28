import type { Locale } from '../locale';
import { commonAr } from './ar';
import { commonEn } from './en';

export { commonAr, commonEn };

type Path<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Path<T[K], `${P}${K}.`>;
}[keyof T & string];
export type MessageKeyOf<M> = Path<M>;

/** Every dotted key of a message tree; used by tests to prove ar and en have the same keys. */
export function messageKeys(node: unknown, prefix = ''): string[] {
  return Object.entries(node as Record<string, unknown>).flatMap(([key, value]) =>
    typeof value === 'string' ? [prefix + key] : messageKeys(value, `${prefix}${key}.`),
  );
}

/** Typed translator over a message tree. Looks up a dotted key, fills `{name}` placeholders and falls back to the key. */
export function createI18n<M>(messages: Record<Locale, M>) {
  function translate(locale: Locale, key: MessageKeyOf<M>, params: Record<string, string | number> = {}): string {
    let node: unknown = messages[locale];
    for (const part of (key as string).split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
    if (typeof node !== 'string') return key;
    return node.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
  }
  return { messages, translate };
}

export const { messages: commonMessages, translate } = createI18n({ ar: commonAr, en: commonEn });
export type MessageKey = MessageKeyOf<typeof commonEn>;
export type Messages = typeof commonEn;
