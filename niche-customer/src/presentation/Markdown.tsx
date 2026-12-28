import type { ReactNode } from 'react';
import { parseMarkdown, type Block, type Inline } from '../domain/markdown';

function inline(nodes: Inline[]): ReactNode[] {
  return nodes.map((node, i) => {
    switch (node.type) {
      case 'text': return node.text;
      case 'strong': return <strong key={i}>{inline(node.children)}</strong>;
      case 'em': return <em key={i}>{inline(node.children)}</em>;
      case 'code': return <code key={i}>{node.text}</code>;
      case 'br': return <br key={i} />;
      case 'link': return <a key={i} href={node.href} {...(/^https?:/i.test(node.href) ? { rel: 'noopener noreferrer nofollow' } : {})}>{inline(node.children)}</a>;
    }
  });
}

function block(node: Block, i: number): ReactNode {
  switch (node.type) {
    case 'heading': {
      const Tag = `h${node.level}` as 'h2' | 'h3' | 'h4';
      return <Tag key={i}>{inline(node.children)}</Tag>;
    }
    case 'paragraph': return <p key={i}>{inline(node.children)}</p>;
    case 'quote': return <blockquote key={i}>{inline(node.children)}</blockquote>;
    case 'rule': return <hr key={i} />;
    case 'list': {
      const Tag = node.ordered ? 'ol' : 'ul';
      return <Tag key={i}>{node.items.map((item, j) => <li key={j}>{inline(item)}</li>)}</Tag>;
    }
  }
}

/** Renders trusted-nothing Markdown as React elements; there is no HTML injection path. */
export function Markdown({ source }: { source: string }) {
  return <div className="prose">{parseMarkdown(source).map(block)}</div>;
}
