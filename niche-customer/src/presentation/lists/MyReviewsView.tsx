'use client';

import { useState } from 'react';
import { ButtonLink, StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { Pager } from '../Pager';
import { useLoad } from '../hooks/useLoad';
import { Stars } from '../product/Stars';
import { Async, ListSkeleton } from '../states/Async';
import { useLocale, useServices } from '../providers/AppProviders';
import { date } from '../view-models';

export function MyReviewsView({ pageSize }: { pageSize: number }) {
  const locale = useLocale();
  const { reviews } = useServices();
  const [page, setPage] = useState(1);
  const { state, retry } = useLoad(() => reviews.mine(page, pageSize), [page]);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  return (
    <section className="section">
      <h1 className="section__title">{t('reviews.title')}</h1>
      <Async state={state} retry={retry} skeleton={<ListSkeleton />}>
        {(data) =>
          data.items.length === 0 ? (
            <StateMessage kind="empty" title={t('reviews.empty')} action={<p>{t('reviews.emptyText')}</p>} />
          ) : (
            <>
              <ul className="review-list">
                {data.items.map((review) => (
                  <li key={review.id} className="review">
                    <Stars locale={locale} average={review.rating} />
                    <p>{review.comment}</p>
                    <time className="ui-muted" dateTime={review.createdAt}>{date(review.createdAt, locale)}</time>
                    <ButtonLink href={`/${locale}/products/${encodeURIComponent(review.productId)}#reviews`}>{t('reviews.edit')}</ButtonLink>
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
