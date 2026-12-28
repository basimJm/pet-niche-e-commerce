import type { Locale } from '@niche/core';
import { translate } from '@/i18n';

export interface Crumb {
  name: string;
  href?: string;
}

export function Breadcrumb({ locale, items }: { locale: Locale; items: Crumb[] }) {
  return (
    <nav className="breadcrumb" aria-label={translate(locale, 'catalog.breadcrumb')}>
      <ol>
        {items.map((item, index) => (
          <li key={item.name}>
            {item.href && index < items.length - 1 ? <a href={item.href}>{item.name}</a> : <span aria-current="page">{item.name}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
