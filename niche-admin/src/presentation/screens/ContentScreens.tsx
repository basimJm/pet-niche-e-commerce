'use client';
import Link from 'next/link';
import { useState } from 'react';
import type { AdminComponents } from '@niche/api-client';
import { ApiError, localized } from '@niche/core';
import { Button } from '@niche/ui';
import type { FieldSpec } from '../../domain/form';
import { useGateway, useLocale, useToast } from '../context';
import { DataList, type Column } from '../kit/DataTable';
import { FormDialog, InlineForm } from '../kit/Form';
import { AsyncView, Badge, PageHeader } from '../kit/states';
import { useAsync } from '../kit/useAsync';

type S = AdminComponents['schemas'];
type Review = S['AdminReview'];
type Broadcast = S['AdminNotificationBroadcast'];
type Page = S['AdminPage'];

const RATINGS = [1, 2, 3, 4, 5];
const REASON: FieldSpec[] = [{ name: 'reason', kind: 'textarea', label: 'admin.common.reason', hint: 'admin.reviews.reasonHint', rule: { maxLength: 500 } }];

export function ReviewsScreen() {
  const { t, date, href, locale } = useLocale();
  const gateway = useGateway();
  const toast = useToast();
  const [target, setTarget] = useState<{ review: Review; hide: boolean; reload: () => void } | null>(null);
  const columns: Column<Review>[] = [
    { key: 'author', header: 'admin.reviews.author', render: (row) => row.authorName },
    { key: 'rating', header: 'admin.reviews.rating', sort: 'rating', render: (row) => <span aria-label={t('admin.reviews.stars', { count: row.rating })}>{'★'.repeat(row.rating)}</span> },
    { key: 'comment', header: 'admin.reviews.comment', render: (row) => <span className="clamp">{row.comment}</span> },
    { key: 'product', header: 'admin.reviews.product', render: (row) => <Link href={href(`/products/${row.productId}`)}>{row.productName ? localized(row.productName, locale) : (row.productSlug ?? row.productId)}</Link> },
    { key: 'status', header: 'admin.common.status', render: (row) => <Badge tone={row.hidden ? 'bad' : 'good'}>{t(row.hidden ? 'admin.reviews.hidden' : 'admin.reviews.visible')}</Badge> },
    { key: 'createdAt', header: 'admin.common.date', sort: 'createdAt', render: (row) => date(row.createdAt) },
  ];
  return (
    <>
      <PageHeader title={t('admin.nav.reviews')} />
      <DataList<Review>
        path="/reviews"
        columns={columns}
        rowKey={(row) => row.id}
        caption={t('admin.nav.reviews')}
        sort="-createdAt"
        searchable
        filters={[
          { name: 'hidden', label: 'admin.common.status', options: [{ value: 'false', label: t('admin.reviews.visible') }, { value: 'true', label: t('admin.reviews.hidden') }] },
          { name: 'rating', label: 'admin.reviews.rating', options: RATINGS.map((value) => ({ value: String(value), label: t('admin.reviews.stars', { count: value }) })) },
        ]}
        actions={(row, reload) => (
          <Button variant={row.hidden ? undefined : 'danger'} onClick={() => setTarget({ review: row, hide: !row.hidden, reload })} aria-label={`${t(row.hidden ? 'admin.reviews.unhide' : 'admin.reviews.hide')} ${row.authorName}`}>
            {t(row.hidden ? 'admin.reviews.unhide' : 'admin.reviews.hide')}
          </Button>
        )}
      />
      {target ? (
        <FormDialog
          title={t(target.hide ? 'admin.reviews.hide' : 'admin.reviews.unhide')}
          message={t(target.hide ? 'admin.reviews.hideMessage' : 'admin.reviews.unhideMessage')}
          fields={target.hide ? REASON : []}
          danger={target.hide}
          onSubmit={async (body) => {
            await gateway.send('POST', `/reviews/${target.review.id}/${target.hide ? 'hide' : 'unhide'}`, target.hide ? body : undefined);
            toast.success(t('admin.common.saved'));
            target.reload();
          }}
          onClose={() => setTarget(null)}
        />
      ) : null}
    </>
  );
}

const BROADCAST: FieldSpec[] = [
  { name: 'title', kind: 'localized', label: 'admin.broadcasts.title', rule: { required: true, maxLength: 100 } },
  { name: 'body', kind: 'localizedArea', label: 'admin.broadcasts.body', rule: { required: true, maxLength: 500 } },
];

export function BroadcastsScreen() {
  const { t, number, text, date } = useLocale();
  const gateway = useGateway();
  const toast = useToast();
  const [version, setVersion] = useState(0);
  const columns: Column<Broadcast>[] = [
    { key: 'title', header: 'admin.broadcasts.title', render: (row) => text(row.title) },
    { key: 'status', header: 'admin.common.status', render: (row) => <Badge tone={row.status === 'sent' ? 'good' : 'info'}>{t(`admin.broadcasts.status.${row.status}`)}</Badge> },
    { key: 'delivered', header: 'admin.broadcasts.delivered', render: (row) => <span className="num">{number(row.delivered)}</span> },
    { key: 'createdAt', header: 'admin.common.date', render: (row) => date(row.createdAt, true) },
  ];
  return (
    <>
      <PageHeader title={t('admin.nav.notifications')} />
      <section className="panel" aria-labelledby="broadcast-new">
        <h2 id="broadcast-new">{t('admin.broadcasts.compose')}</h2>
        <p className="muted">{t('admin.broadcasts.composeHint')}</p>
        <InlineForm
          key={version}
          mode="create"
          fields={BROADCAST}
          label={t('admin.broadcasts.send')}
          onSubmit={async (body) => {
            await gateway.send('POST', '/notifications/broadcast', body);
            toast.success(t('admin.broadcasts.queued'));
            setVersion((n) => n + 1);
          }}
        />
      </section>
      <section aria-labelledby="broadcast-history">
        <h2 id="broadcast-history">{t('admin.broadcasts.history')}</h2>
        <DataList<Broadcast> path="/notifications/broadcasts" columns={columns} rowKey={(row) => row.id} caption={t('admin.broadcasts.history')} version={version} />
      </section>
    </>
  );
}

const PAGE_FIELDS: FieldSpec[] = [
  { name: 'title', kind: 'localized', label: 'admin.pages.title', rule: { maxLength: 200 } },
  { name: 'content', kind: 'markdown', label: 'admin.pages.content', hint: 'admin.pages.contentHint' },
  { name: 'isPublished', kind: 'checkbox', label: 'admin.pages.published' },
];

export function PagesScreen() {
  const { t, date, href } = useLocale();
  const gateway = useGateway();
  const state = useAsync(() => gateway.get<Page[]>('/pages'), []);
  return (
    <>
      <PageHeader title={t('admin.nav.pages')} />
      <AsyncView state={state} rows={4}>
        {(pages) => (
          <ul className="plain-list cards-list" aria-label={t('admin.nav.pages')}>
            {pages.map((page) => (
              <li key={page.slug} className="row-line">
                <span>
                  <strong>{t(`admin.pages.slug.${page.slug}`)}</strong>{' '}
                  <Badge tone={page.isPublished ? 'good' : 'neutral'}>{t(page.isPublished ? 'admin.pages.published' : 'admin.pages.draft')}</Badge>
                  <br />
                  <small className="muted">{page.updatedAt ? date(page.updatedAt, true) : t('admin.pages.notCreated')}</small>
                </span>
                <Link className="ui-button" href={href(`/pages/${page.slug}`)} aria-label={`${t('admin.common.edit')} ${t(`admin.pages.slug.${page.slug}`)}`}>
                  {t('admin.common.edit')}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AsyncView>
    </>
  );
}

export function PageEditorScreen({ slug }: { slug: string }) {
  const { t, href } = useLocale();
  const gateway = useGateway();
  const toast = useToast();
  // A page that cannot be found is offered as a new, empty page; saving it creates it (or reports why it cannot).
  const state = useAsync(
    () =>
      gateway.get<Page>(`/pages/${slug}`).catch((error: unknown): Page => {
        if (error instanceof ApiError && error.status === 404) return { slug: slug as Page['slug'], title: { ar: '', en: '' }, content: { ar: '', en: '' }, isPublished: false, exists: false, updatedAt: null };
        throw error;
      }),
    [slug],
  );
  return (
    <AsyncView state={state}>
      {(page) => (
        <>
          <PageHeader title={t(`admin.pages.slug.${page.slug}`)} back={{ href: href('/pages'), label: t('admin.nav.pages') }} />
          <div className="panel panel--form">
            <InlineForm
              key={page.updatedAt ?? 'new'}
              fields={PAGE_FIELDS}
              row={page}
              onSubmit={async (body) => {
                await gateway.send('PUT', `/pages/${slug}`, { title: body.title ?? { ar: '', en: '' }, content: body.content ?? { ar: '', en: '' }, isPublished: Boolean(body.isPublished) });
                toast.success(t('admin.common.saved'));
                state.reload();
              }}
            />
          </div>
        </>
      )}
    </AsyncView>
  );
}
