import { createElement, type ReactNode } from 'react';

const SAFE_URL = /^(https?:\/\/|\/|#|mailto:)/i;

/** Only http(s), mailto, relative and anchor links are kept; everything else (javascript:, data:) becomes plain text. */
export const safeUrl = (url: string): string | null => (SAFE_URL.test(url.trim()) ? url.trim() : null);

const INLINE = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;

/** Inline Markdown (bold, italic, code, links) as React nodes. Text stays text, so raw HTML can never run. */
function inline(text: string, keyBase: string): ReactNode[] {
  return text.split(INLINE).filter(Boolean).map((part, index) => {
    const key = `${keyBase}-${index}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return createElement('strong', { key }, part.slice(2, -2));
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return createElement('em', { key }, part.slice(1, -1));
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return createElement('code', { key }, part.slice(1, -1));
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (link) {
      const href = safeUrl(link[2] as string);
      return href ? createElement('a', { key, href, rel: 'noopener noreferrer nofollow' }, link[1]) : link[1];
    }
    return part;
  });
}

/** Block Markdown: headings, bullet lists, paragraphs. Returns React elements only. */
export function renderMarkdown(source: string): ReactNode[] {
  const blocks = source.replace(/\r\n/g, '\n').split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
  return blocks.map((block, index) => {
    const key = `b${index}`;
    const heading = /^(#{1,3})\s+(.*)$/.exec(block);
    if (heading) return createElement(`h${(heading[1] as string).length + 1}`, { key }, inline(heading[2] as string, key));
    const lines = block.split('\n');
    if (lines.every((line) => /^[-*]\s+/.test(line))) {
      return createElement('ul', { key }, lines.map((line, row) => createElement('li', { key: `${key}-${row}` }, inline(line.replace(/^[-*]\s+/, ''), `${key}-${row}`))));
    }
    return createElement('p', { key }, inline(lines.join(' '), key));
  });
}
