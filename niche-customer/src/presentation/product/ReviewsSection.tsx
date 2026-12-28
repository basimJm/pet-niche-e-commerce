import type { Locale } from '@niche/core';
import { StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import type { ReviewsPage } from '../../application/ports';
import { REVIEW_SORTS, reviewHref, type ReviewFilters } from '../../domain/review-query';
import { Pagination } from '../catalog/Pagination';
import { date } from '../view-models';
import { ReviewForm } from './ReviewForm';
import { Stars } from './Stars';
import { AppLink } from '@/presentation/links';

const SORT_LABEL = { '-createdAt': 'product.sortNewest', '-rating': 'product.sortHighest', rating: 'product.sortLowest' } as const;

export function ReviewsSection({ locale, path, productId, filters, data }: { locale: Locale; path: string; productId: string; filters: ReviewFilters; data: ReviewsPage }) {
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);
  const { summary } = data;
  return (
    <section className="reviews" id="reviews" aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="section__title">
        {t('product.reviews')}
      </h2>
      {summary.count > 0 ? (
        <div className="reviews__summary">
          <p className="reviews__average">
            <strong>{summary.average}</strong>
            <Stars locale={locale} average={summary.average} />
            <span>{t('product.reviewsCount', { count: summary.count })}</span>
          </p>
          <ul className="reviews__bars">
            {([5, 4, 3, 2, 1] as const).map((n) => (
              <li key={n}>
                <AppLink href={reviewHref(path, filters, { rating: filters.rating === n ? null : n })} aria-current={filters.rating === n ? 'true' : undefined}>
                  {t('product.stars', { n })}
                </AppLink>
                <span className="reviews__bar" aria-hidden="true">
                  <span style={{ width: `${(summary.distribution[n] / summary.count) * 100}%` }} />
                </span>
                <span>{summary.distribution[n]}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <ReviewForm locale={locale} productId={productId} />
      {summary.count > 0 || filters.rating ? (
        <nav className="chips" aria-label={t('catalog.sort')}>
          {REVIEW_SORTS.map((sort) => (
            <AppLink key={sort} className="chip" href={reviewHref(path, filters, { sort })} aria-current={filters.sort === sort ? 'true' : undefined}>
              {t(SORT_LABEL[sort])}
            </AppLink>
          ))}
          {filters.rating ? (
            <AppLink className="chip" href={reviewHref(path, filters, { rating: null })}>
              {t('product.allRatings')}
            </AppLink>
          ) : null}
        </nav>
      ) : null}
      {data.items.length === 0 ? (
        <StateMessage kind="empty" title={t('product.noReviews')} />
      ) : (
        <ul className="reviews__list">
          {data.items.map((review) => (
            <li key={review.id} className="review">
              <div className="review__head">
                <Stars locale={locale} average={review.rating} />
                <strong>{review.authorName}</strong>
                {review.verifiedBuyer ? <span className="ui-badge review__verified">{t('product.verified')}</span> : null}
                <time dateTime={review.createdAt}>{date(review.createdAt, locale)}</time>
              </div>
              <p>{review.comment}</p>
            </li>
          ))}
        </ul>
      )}
      <Pagination locale={locale} current={data.meta.page} total={data.meta.totalPages} href={(page) => reviewHref(path, filters, { page })} />
    </section>
  );
}
