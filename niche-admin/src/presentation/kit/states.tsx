'use client';
import Link from 'next/link';
import { isApiError, NetworkError } from '@niche/core';
import { Button, Skeleton, StateMessage, Tag } from '@niche/ui';
import type { ReactNode } from 'react';
import { useLocale } from '../context';

/** Server messages are already in the request language; anything else gets a generic text. */
export function useErrorText(): (error: unknown) => string {
  const { t } = useLocale();
  return (error) => (isApiError(error) ? error.message : error instanceof NetworkError ? t('admin.common.network') : t('common.error'));
}

export function LoadingState({ rows = 4 }: { rows?: number }) {
  const { t } = useLocale();
  return (
    <div className="loading" role="status" aria-busy="true" aria-label={t('common.loading')}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height="2.5rem" />
      ))}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useLocale();
  const text = useErrorText();
  return (
    <StateMessage
      kind="error"
      title={text(error)}
      action={
        onRetry ? (
          <Button variant="primary" onClick={onRetry}>
            {t('common.retry')}
          </Button>
        ) : undefined
      }
    />
  );
}

export function EmptyState({ title, action }: { title?: string; action?: ReactNode }) {
  const { t } = useLocale();
  return <StateMessage kind="empty" title={title ?? t('common.empty')} action={action} />;
}

/** Loading, error and ready for any `useAsync` result. */
export function AsyncView<T>({ state, children, rows }: { state: { status: string; data: T | undefined; error: unknown; reload: () => void }; children: (data: T) => ReactNode; rows?: number }) {
  if (state.data !== undefined) return <>{children(state.data)}</>;
  if (state.status === 'error') return <ErrorState error={state.error} onRetry={state.reload} />;
  return <LoadingState rows={rows} />;
}

export function PageHeader({ title, back, actions, meta, level = 1 }: { title: string; back?: { href: string; label: string }; actions?: ReactNode; meta?: ReactNode; level?: 1 | 2 }) {
  const Heading = `h${level}` as const;
  return (
    <header className="page-head">
      <div className="page-head__main">
        {back ? (
          <Link className="page-head__back" href={back.href}>
            {back.label}
          </Link>
        ) : null}
        <div className="page-head__title">
          <Heading>{title}</Heading>
          {meta}
        </div>
      </div>
      {actions ? <div className="page-head__actions">{actions}</div> : null}
    </header>
  );
}

export type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'info';

const TAG_TONE = { neutral: 'neutral', good: 'success', warn: 'warning', bad: 'danger', info: 'info' } as const;

/** Status pill: the domain tones map onto the shared Tag; the dot keeps the state readable without colour alone. */
export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <Tag tone={TAG_TONE[tone]} dot>
      {children}
    </Tag>
  );
}
