'use client';

import { useState } from 'react';
import { ProductCard, StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { Pager } from '../Pager';
import { useLoad } from '../hooks/useLoad';
import { Async, ListSkeleton } from '../states/Async';
import { PageHeading } from '../PageHeading';
import { useLocale, useServices, useWishlist, useToast } from '../providers/AppProviders';
import { errorMessage } from '../../application/errors';
import { toCardProps } from '../view-models';
import { ButtonLink } from '@/presentation/links';

export function WishlistView({ pageSize }: { pageSize: number }) {
  const locale = useLocale();
  const { wishlist: gateway } = useServices();
  const wishlist = useWishlist();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const { state, retry, reload } = useLoad(() => gateway.list(page, pageSize), [page]);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const remove = async (id: string) => {
    try {
      await wishlist.toggle(id);
      toast(t('wishlist.removed'));
      await reload();
    } catch (e) {
      toast(errorMessage(locale, e), 'error');
    }
  };

  return (
    <section className="section">
      <PageHeading title={t('wishlist.title')} />
      <Async state={state} retry={retry} skeleton={<ListSkeleton />}>
        {(data) =>
          data.items.length === 0 ? (
            <StateMessage kind="empty" title={t('wishlist.empty')} action={<><p>{t('wishlist.emptyText')}</p><ButtonLink variant="primary" href={`/${locale}/products`}>{t('home.shopNow')}</ButtonLink></>} />
          ) : (
            <>
              <ul className="grid">
                {data.items.map((product) => (
                  <li key={product.id} className="grid__item">
                    <ProductCard {...toCardProps(product, locale)} />
                    <button type="button" className="chip" onClick={() => remove(product.id)}>{t('wishlist.remove')}</button>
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
