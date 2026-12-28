/**
 * A deliberately small Markdown subset that produces a data tree, never HTML.
 * Raw HTML is dropped (script/style with their content), links are limited to safe schemes,
 * and images are not supported. Rendering is done by React, which escapes all text.
 */
export type Inline =
  | { type: 'text'; text: string }
  | { type: 'strong' | 'em'; children: Inline[] }
  | { type: 'code'; text: string }
  | { type: 'br' }
  | { type: 'link'; href: string; children: Inline[] };

export type Block =
  | { type: 'heading'; level: 2 | 3 | 4; children: Inline[] }
  | { type: 'paragraph'; children: Inline[] }
  | { type: 'list'; ordered: boolean; items: Inline[][] }
  | { type: 'quote'; children: Inline[] }
  | { type: 'rule' };

const SAFE_SCHEMES = ['http:', 'https:', 'mailto:', 'tel:'];

/** Returns the link target when it is safe, otherwise null. Relative links stay inside the site. */
export function safeHref(raw: string): string | null {
  // Browsers ignore whitespace and control characters inside a scheme (`java\tscript:`).
  const href = raw.trim().replace(/\s|\p{Cc}/gu, '');
  if (!href) return null;
  if (href.startsWith('//') || href.startsWith('\\')) return null;
  if (href.startsWith('/') || href.startsWith('#') || href.startsWith('?')) return href;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(href);
  if (!scheme) return href;
  return SAFE_SCHEMES.includes(`${(scheme[1] as string).toLowerCase()}:`) ? href : null;
}

function stripHtml(text: string): string {
  return text
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?[a-z!][^>]*>?/gi, '')
    .replace(/<(?=[a-z/!])/gi, '');
}

const PATTERN = /(\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_|`([^`]+)`|!?\[([^\]]*)\]\(([^)\s]*)(?:\s+"[^"]*")?\))/;

export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  let rest = stripHtml(source);
  while (rest.length > 0) {
    const match = PATTERN.exec(rest);
    if (!match) {
      out.push({ type: 'text', text: rest });
      break;
    }
    if (match.index > 0) out.push({ type: 'text', text: rest.slice(0, match.index) });
    const [whole, , strongA, strongB, emA, emB, code, label, target] = match;
    if (strongA ?? strongB) out.push({ type: 'strong', children: parseInline((strongA ?? strongB) as string) });
    else if (emA ?? emB) out.push({ type: 'em', children: parseInline((emA ?? emB) as string) });
    else if (code !== undefined) out.push({ type: 'code', text: code });
    else if (whole.startsWith('!')) out.push({ type: 'text', text: label as string });
    else {
      const href = safeHref(target as string);
      const children = parseInline(label as string);
      if (href) out.push({ type: 'link', href, children });
      else out.push(...children);
    }
    rest = rest.slice(match.index + whole.length);
  }
  return out;
}

const withBreaks = (lines: string[]): Inline[] =>
  lines.flatMap((line, i) => (i === 0 ? parseInline(line) : [{ type: 'br' } as Inline, ...parseInline(line)]));

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (paragraph.length > 0) blocks.push({ type: 'paragraph', children: withBreaks(paragraph) });
    if (list) blocks.push({ type: 'list', ordered: list.ordered, items: list.items.map(parseInline) });
    paragraph = [];
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const bullet = /^[-*+]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    if (!line) flush();
    else if (heading) {
      flush();
      // The page title is the h1; content headings start at h2.
      blocks.push({ type: 'heading', level: Math.min(4, Math.max(2, (heading[1] as string).length)) as 2 | 3 | 4, children: parseInline(heading[2] as string) });
    } else if (/^([-*_])(\s*\1){2,}$/.test(line)) {
      flush();
      blocks.push({ type: 'rule' });
    } else if (bullet || numbered) {
      const ordered = !bullet;
      if (list && list.ordered !== ordered) flush();
      else if (paragraph.length > 0) flush();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)?.[1] as string);
    } else if (line.startsWith('>')) {
      flush();
      blocks.push({ type: 'quote', children: parseInline(line.replace(/^>\s?/, '')) });
    } else {
      if (list) flush();
      paragraph.push(line);
    }
  }
  flush();
  return blocks;
}
