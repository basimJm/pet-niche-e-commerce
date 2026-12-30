'use client';

import { useState } from 'react';
import { Button, StateMessage } from '@niche/ui';
import { translate } from '@/i18n';
import { errorMessage, isApiError, isNotFound } from '../../application/errors';
import { imageUrl } from '../../domain/media';
import { isProblemStatus, trackSteps } from '../../domain/order';
import { CheckIcon } from '../icons';
import { useLoad } from '../hooks/useLoad';
import { Async } from '../states/Async';
import { PageHeading } from '../PageHeading';
import { useLocale, useServices, useToast } from '../providers/AppProviders';
import { date, money } from '../view-models';
import { statusLabel } from './status';
import { AppLink, ButtonLink } from '@/presentation/links';

export function OrderDetailView({ number, justPlaced }: { number: string; justPlaced: boolean }) {
  const locale = useLocale();
  const { orders } = useServices();
  const toast = useToast();
  const { state, retry, set, reload } = useLoad(() => orders.get(number), [number]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);

  const cancel = async () => {
    setBusy(true);
    setError(null);
    try {
      set(await orders.cancel(number));
      setConfirming(false);
      toast(t('orders.cancelled'));
    } catch (e) {
      setError(isApiError(e, 'ORDER_CANNOT_CANCEL') ? t('orders.cancelFailed') : errorMessage(locale, e));
      setConfirming(false);
      // The order moved on in the meantime: show what it looks like now.
      await reload();
    } finally {
      setBusy(false);
    }
  };

  if (state.status === 'error' && isNotFound(state.error)) {
    return <StateMessage kind="empty" title={t('orders.notFound')} action={<ButtonLink href={`/${locale}/orders`}>{t('orders.back')}</ButtonLink>} />;
  }

  return (
    <section className="section">
      <Async state={state} retry={retry}>
        {(order) => {
          const steps = trackSteps(order.status);
          return (
            <>
              {justPlaced ? <StateMessage kind="success" title={t('checkout.placed')} action={<p>{t('orders.thanks')}</p>} /> : null}
              <PageHeading
                title={t('orders.number', { number: order.orderNumber })}
                lead={t('orders.placedOn', { date: date(order.createdAt, locale, true) })}
                back={<AppLink className="back-link" href={`/${locale}/orders`}>{t('orders.back')}</AppLink>}
              >
                <p><span className="status" data-status={order.status}>{statusLabel(locale, order.status)}</span></p>
              </PageHeading>

              <section className="track-card" aria-labelledby="track-title">
              <h2 id="track-title">{t('orders.tracking')}</h2>
              {steps ? (
                <ol className="track" aria-label={t('orders.tracking')}>
                  {steps.map((step) => (
                    <li key={step.status} data-state={step.state} aria-current={step.state === 'current' ? 'step' : undefined}>
                      <span className="track__dot">{step.state === 'done' ? <CheckIcon /> : null}</span>
                      <span>{statusLabel(locale, step.status)}</span>
                    </li>
                  ))}
                </ol>
              ) : null}
              {isProblemStatus(order.status) ? <p className="notice">{statusLabel(locale, order.status)}</p> : null}
              <ul className="timeline">
                {[...order.timeline].reverse().map((entry) => (
                  <li key={`${entry.status}-${entry.at}`}>
                    <strong>{statusLabel(locale, entry.status)}</strong> <time dateTime={entry.at}>{date(entry.at, locale, true)}</time>
                  </li>
                ))}
              </ul>
              {order.trackingNumber ? <p className="ui-muted">#{order.trackingNumber}</p> : null}
              </section>

              <div className="cart">
                <ul className="cart__lines">
                  {order.items.map((item) => {
                    const src = imageUrl(item.image, 'thumb');
                    return (
                      <li key={item.id} className="cart-line cart-line--static">
                        {src ? <img src={src} alt="" loading="lazy" /> : <span className="cart-line__img" />}
                        <div className="cart-line__info">
                          <strong>{item.name[locale]}</strong>
                          <p className="ui-muted">{[item.variant.color?.[locale], item.variant.size].filter(Boolean).join(' · ')}</p>
                          <p>× {item.quantity}</p>
                        </div>
                        <p className="cart-line__total">{money(item.lineTotal, locale)}</p>
                      </li>
                    );
                  })}
                </ul>
                <aside className="cart__summary">
                  <h2>{t('orders.delivery')}</h2>
                  <address>
                    {order.address.recipientName}
                    <br />
                    {order.address.cityName[locale]}, {order.address.areaName[locale]}
                    <br />
                    {order.address.street}
                    {order.address.building ? `, ${order.address.building}` : ''}
                  </address>
                  <h2>{t('orders.payment')}</h2>
                  <p>{t('checkout.cod')}</p>
                  <dl className="totals">
                    <div><dt>{t('orders.subtotal')}</dt><dd>{money(order.subtotal, locale)}</dd></div>
                    <div><dt>{t('orders.deliveryFee')}</dt><dd>{money(order.deliveryFee, locale)}</dd></div>
                    <div className="totals__grand"><dt>{t('orders.total')}</dt><dd>{money(order.total, locale)}</dd></div>
                  </dl>
                  {error ? <p className="form-error" role="alert">{error}</p> : null}
                  {order.canCancel && !confirming ? <Button onClick={() => setConfirming(true)}>{t('orders.cancel')}</Button> : null}
                  {confirming ? (
                    <div className="confirm" role="alertdialog" aria-label={t('orders.cancelConfirm')}>
                      <p><strong>{t('orders.cancelConfirm')}</strong> {t('orders.cancelText')}</p>
                      <div className="form__actions">
                        <Button variant="primary" disabled={busy} onClick={cancel}>{t('orders.cancel')}</Button>
                        <Button onClick={() => setConfirming(false)}>{t('orders.keep')}</Button>
                      </div>
                    </div>
                  ) : null}
                </aside>
              </div>
            </>
          );
        }}
      </Async>
    </section>
  );
}
