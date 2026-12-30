'use client';

import { useState } from 'react';
import { Button, StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { errorMessage } from '../../application/errors';
import { Pager } from '../Pager';
import { useLoad } from '../hooks/useLoad';
import { Async, ListSkeleton } from '../states/Async';
import { PageHeading } from '../PageHeading';
import { useLocale, useNotifications, useServices, useToast } from '../providers/AppProviders';
import { date } from '../view-models';

export function NotificationsView({ pageSize }: { pageSize: number }) {
  const locale = useLocale();
  const { notifications: gateway } = useServices();
  const badge = useNotifications();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const { state, retry, reload } = useLoad(() => gateway.list({ page, limit: pageSize }), [page]);
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
      await reload();
    } catch (e) {
      toast(errorMessage(locale, e), 'error');
    }
  };

  return (
    <section className="section">
      <PageHeading title={t('notifications.title')} />
      <Async state={state} retry={retry} skeleton={<ListSkeleton />}>
        {(data) =>
          data.items.length === 0 ? (
            <StateMessage kind="empty" title={t('notifications.empty')} action={<p>{t('notifications.emptyText')}</p>} />
          ) : (
            <>
              <div className="toolbar">
                <p>{data.unread > 0 ? t('notifications.unread', { count: data.unread }) : t('notifications.allRead')}</p>
                {data.unread > 0 ? <Button onClick={() => run(async () => { await gateway.markAllRead(); badge.set(0); })}>{t('notifications.markAll')}</Button> : null}
              </div>
              <ul className="notification-list">
                {data.items.map((item) => (
                  <li key={item.id} className="notification" data-read={item.read}>
                    <div>
                      <strong>{item.title[locale]}</strong>
                      <p>{item.body[locale]}</p>
                      <time className="ui-muted" dateTime={item.createdAt}>{date(item.createdAt, locale, true)}</time>
                    </div>
                    {!item.read ? <Button onClick={() => run(async () => { await gateway.markRead(item.id); await badge.refresh(); })}>{t('notifications.markRead')}</Button> : null}
                  </li>
                ))}
              </ul>
              <Pager meta={data.meta} onPage={setPage} />
            </>
          )
        }
      </Async>
    </section>
  );
}
