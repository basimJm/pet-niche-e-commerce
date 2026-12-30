'use client';

import { useState } from 'react';
import { StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { Pager } from '../Pager';
import { useLoad } from '../hooks/useLoad';
import { Async, ListSkeleton } from '../states/Async';
import { PageHeading } from '../PageHeading';
import { useLocale, useServices } from '../providers/AppProviders';
import { settings } from '../../infrastructure/settings';
import { date, money } from '../view-models';
import { statusLabel } from './status';
import { AppLink, ButtonLink } from '@/presentation/links';

export function OrdersView() {
  const locale = useLocale();
  const { orders } = useServices();
  const [group, setGroup] = useState<'active' | 'closed'>('active');
  const [page, setPage] = useState(1);
  const { state, retry } = useLoad(() => orders.list({ page, limit: settings.listPageSize, group }), [group, page]);
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);

  return (
    <section className="section">
      <PageHeading title={t('orders.title')} />
      <div className="chips" role="group" aria-label={t('orders.title')}>
        {(['active', 'closed'] as const).map((g) => (
          <button key={g} type="button" className="chip" aria-pressed={group === g} onClick={() => { setGroup(g); setPage(1); }}>
            {t(g === 'active' ? 'orders.active' : 'orders.closed')}
          </button>
        ))}
      </div>
      <Async state={state} retry={retry} skeleton={<ListSkeleton />}>
        {(data) =>
          data.items.length === 0 ? (
            <StateMessage kind="empty" title={t('orders.empty')} action={<><p>{t('orders.emptyText')}</p><ButtonLink variant="primary" href={`/${locale}/products`}>{t('cart.continue')}</ButtonLink></>} />
          ) : (
            <>
              <ul className="order-list">
                {data.items.map((order) => (
                  <li key={order.id} className="order-card">
                    <div>
                      <AppLink className="order-card__number" href={`/${locale}/orders/${encodeURIComponent(order.orderNumber)}`}>
                        {t('orders.number', { number: order.orderNumber })}
                      </AppLink>
                      <p className="ui-muted">
                        {t('orders.placedOn', { date: date(order.createdAt, locale) })} · {t('orders.items', { count: order.itemCount })}
                      </p>
                    </div>
                    <span className="status" data-status={order.status}>{statusLabel(locale, order.status)}</span>
                    <strong>{money(order.total, locale)}</strong>
                    <ButtonLink href={`/${locale}/orders/${encodeURIComponent(order.orderNumber)}`}>{t('orders.view')}</ButtonLink>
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
