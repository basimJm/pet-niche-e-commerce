import type { ReactNode } from 'react';

/** Calm editorial page title: optional back link above, optional lead below. */
export function PageHeading({ title, lead, back, children }: { title: string; lead?: string | null; back?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head">
      {back}
      <h1 className="page-head__title">{title}</h1>
      {lead ? <p className="page-head__lead">{lead}</p> : null}
      {children}
    </header>
  );
}
