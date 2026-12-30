'use client';

import { useState } from 'react';
import { StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { Pager } from '../Pager';
import { useLoad } from '../hooks/useLoad';
import { Stars } from '../product/Stars';
import { Async, ListSkeleton } from '../states/Async';
import { PageHeading } from '../PageHeading';
import { useLocale, useServices } from '../providers/AppProviders';
import { date } from '../view-models';
import { AppLink, ButtonLink } from '@/presentation/links';

export function MyReviewsView({ pageSize }: { pageSize: number }) {
  const locale = useLocale();
  const { reviews } = useServices();
  const [page, setPage] = useState(1);
  const { state, retry } = useLoad(() => reviews.mine(page, pageSize), [page]);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  return (
    <section className="section">
      <PageHeading title={t('reviews.title')} />
      <Async state={state} retry={retry} skeleton={<ListSkeleton />}>
        {(data) =>
          data.items.length === 0 ? (
            <StateMessage kind="empty" title={t('reviews.empty')} action={<p>{t('reviews.emptyText')}</p>} />
          ) : (
            <>
              <ul className="review-list">
                {data.items.map((review) => (
                  <li key={review.id} className="review">
                    <h2 className="review__product">
                      {review.productSlug && review.productName ? <AppLink href={`/${locale}/products/${encodeURIComponent(review.productSlug)}#reviews`}>{review.productName[locale]}</AppLink> : t('reviews.unavailable')}
                    </h2>
                    <Stars locale={locale} average={review.rating} />
                    <p>{review.comment}</p>
                    <time className="ui-muted" dateTime={review.createdAt}>{date(review.createdAt, locale)}</time>
                    {review.productSlug ? <ButtonLink href={`/${locale}/products/${encodeURIComponent(review.productSlug)}#reviews`}>{t('reviews.edit')}</ButtonLink> : null}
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
