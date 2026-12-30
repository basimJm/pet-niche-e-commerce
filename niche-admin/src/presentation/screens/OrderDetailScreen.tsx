'use client';
import Link from 'next/link';
import { useState } from 'react';
import type { AdminComponents } from '@niche/api-client';
import { Button } from '@niche/ui';
import type { MessageKey } from '@/i18n';
import type { FieldSpec, Values } from '../../domain/form';
import { canEditShipment, canRefund, canSwitchSupplier, FLOW, nextSupplierStep, type FlowAction, type Requirement } from '../../domain/order-flow';
import { useGateway, useLocale, useToast } from '../context';
import { FormDialog } from '../kit/Form';
import { Modal } from '../kit/Modal';
import { useOptions } from '../kit/options';
import { AsyncView, Badge, PageHeader, useErrorText } from '../kit/states';
import { useAsync } from '../kit/useAsync';
import { Thumb } from './crud';
import { StatusBadge } from './OrdersScreen';

type S = AdminComponents['schemas'];
type Order = S['AdminOrder'];
type Option = { value: string; label: string };

type Dialog =
  | { kind: 'transition'; action: FlowAction }
  | { kind: 'supplier'; supplierId: string; status: 'ACCEPTED' | 'PREPARING' | 'READY' | 'DECLINED' }
  | { kind: 'switch' }
  | { kind: 'refund' }
  | { kind: 'shipment' }
  | { kind: 'correct' }
  | null;

const money = (name: string, label: MessageKey, required = true): FieldSpec => ({ name, kind: 'money', label, rule: { required, min: 0 } });

function requirementFields(requires: Requirement[], companies: Option[], to: string): FieldSpec[] {
  const fields: FieldSpec[] = [];
  if (requires.includes('companyAndCost')) {
    fields.push({ name: 'companyId', kind: 'select', label: 'admin.orders.company', options: companies, rule: { required: true } }, money('cost', 'admin.orders.cost'), { name: 'trackingNumber', kind: 'text', label: 'admin.orders.tracking' });
  }
  if (requires.includes('person')) {
    fields.push({ name: 'personName', kind: 'text', label: 'admin.orders.personName', rule: { required: true } }, { name: 'personPhone', kind: 'tel', label: 'admin.orders.personPhone', rule: { required: true } });
  }
  if (requires.includes('cost')) fields.push(money('cost', 'admin.orders.failedCost', false));
  if (requires.includes('reason')) fields.push({ name: 'reason', kind: 'textarea', label: 'admin.common.reason', rule: { required: true } });
  if (to === 'RETURNED') fields.push({ name: 'restock', kind: 'checkbox', label: 'admin.orders.restock', hint: 'admin.orders.restockHint', initial: true });
  return fields;
}

function SwitchDialog({ order, onDone, onClose }: { order: Order; onDone: () => void; onClose: () => void }) {
  const { t, text } = useLocale();
  const gateway = useGateway();
  const toast = useToast();
  const errorText = useErrorText();
  const products = useAsync(() => gateway.list<S['AdminProduct']>('/products', { status: 'active', limit: 100 }), []);
  const [picks, setPicks] = useState<Record<string, { productId: string; variantId: string }>>({});
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const catalog = products.data?.items ?? [];
  const chosen = Object.entries(picks).filter(([, pick]) => pick.productId && pick.variantId);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await gateway.send('POST', `/orders/${order.id}/switch-supplier`, { items: chosen.map(([itemId, pick]) => ({ itemId, ...pick })), ...(reason.trim() ? { reason: reason.trim() } : {}) });
      toast.success(t('admin.orders.updated'));
      onDone();
      onClose();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={t('admin.orders.switchTitle')} onClose={onClose} wide>
      <form
        className="modal__body"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <p>{t('admin.orders.switchHint')}</p>
        {order.items.map((item) => {
          const pick = picks[item.id] ?? { productId: '', variantId: '' };
          const product = catalog.find((entry) => entry.id === pick.productId);
          return (
            <fieldset key={item.id} className="field-group">
              <legend>{text(item.name)}</legend>
              <div className="field">
                <label htmlFor={`sw-p-${item.id}`}>{t('admin.orders.switchProduct')}</label>
                <select id={`sw-p-${item.id}`} value={pick.productId} onChange={(event) => setPicks({ ...picks, [item.id]: { productId: event.target.value, variantId: catalog.find((entry) => entry.id === event.target.value)?.variants[0]?.id ?? '' } })}>
                  <option value="">{t('admin.common.none')}</option>
                  {catalog.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {text(entry.name)}
                    </option>
                  ))}
                </select>
              </div>
              {product ? (
                <div className="field">
                  <label htmlFor={`sw-v-${item.id}`}>{t('admin.orders.switchVariant')}</label>
                  <select id={`sw-v-${item.id}`} value={pick.variantId} onChange={(event) => setPicks({ ...picks, [item.id]: { ...pick, variantId: event.target.value } })}>
                    {product.variants.map((variant) => (
                      <option key={variant.id} value={variant.id}>
                        {variant.sku}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </fieldset>
          );
        })}
        <div className="field">
          <label htmlFor="sw-reason">{t('admin.common.reason')}</label>
          <textarea id="sw-reason" rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
        </div>
        {error ? (
          <p className="field__error" role="alert">
            {error}
          </p>
        ) : null}
        <footer className="modal__foot">
          <Button type="button" onClick={onClose}>
            {t('admin.common.cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={busy || chosen.length === 0}>
            {busy ? t('admin.common.saving') : t('admin.orders.switchSubmit')}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

function Items({ order }: { order: Order }) {
  const { t, text, money: format } = useLocale();
  return (
    <section className="panel" aria-labelledby="order-items">
      <h2 id="order-items">{t('admin.orders.items')}</h2>
      <div className="table-wrap" tabIndex={0} role="region" aria-label={t('admin.orders.items')}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">{t('admin.orders.item')}</th>
              <th scope="col" data-num="true">{t('admin.orders.qty')}</th>
              <th scope="col" data-num="true">{t('admin.orders.price')}</th>
              <th scope="col" data-num="true">{t('admin.orders.supplierCost')}</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.id}>
                <td>
                  <div className="item">
                    <Thumb media={item.image} />
                    <div className="cell-stack">
                      <span>{text(item.name)}</span>
                      <small className="muted">
                        {item.variantLabel?.sku ? <bdi>{item.variantLabel.sku}</bdi> : null}
                        {item.variantLabel?.sku ? ' · ' : null}
                        {item.stockHeld ? t('admin.orders.stockHeld') : t('admin.orders.stockFree')}
                      </small>
                    </div>
                  </div>
                </td>
                <td data-num="true">{item.quantity}</td>
                <td data-num="true">{format(item.salePrice)}</td>
                <td data-num="true">{format(item.supplierCost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Money({ order }: { order: Order }) {
  const { t, money: format } = useLocale();
  const rows: [MessageKey, number][] = [
    ['admin.orders.gross', order.grossAmount],
    ['admin.orders.discount', order.discountAmount],
    ['admin.orders.subtotal', order.subtotal],
    ['admin.orders.deliveryFee', order.deliveryFee],
    ['admin.common.total', order.total],
    ['admin.orders.deliveryCost', order.deliveryCostTotal],
    ['admin.orders.refunded', order.refundedAmount],
  ];
  return (
    <section className="panel" aria-labelledby="order-money">
      <h2 id="order-money">{t('admin.orders.money')}</h2>
      <dl className="facts">
        {rows.map(([label, value]) => (
          <div key={label} className="facts__row" data-strong={label === 'admin.common.total' || undefined}>
            <dt>{t(label)}</dt>
            <dd className="num">{format(value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Delivery({ order, companies }: { order: Order; companies: Option[] }) {
  const { t, text, money: format, date } = useLocale();
  const address = order.address;
  return (
    <section className="panel" aria-labelledby="order-address">
      <h2 id="order-address">{t('admin.orders.address')}</h2>
      <dl className="facts">
        <div className="facts__row">
          <dt>{t('admin.common.name')}</dt>
          <dd>{address.recipientName}</dd>
        </div>
        <div className="facts__row">
          <dt>{t('admin.common.phone')}</dt>
          <dd>
            <bdi>{address.phone}</bdi>
          </dd>
        </div>
        <div className="facts__row">
          <dt>{t('admin.locations.city')}</dt>
          <dd>
            {text(address.cityName)} / {text(address.areaName)}
          </dd>
        </div>
        <div className="facts__row">
          <dt>{t('admin.partners.address')}</dt>
          <dd>{[address.street, address.building, address.apartment].filter(Boolean).join(', ')}</dd>
        </div>
        {address.deliveryNotes ? (
          <div className="facts__row">
            <dt>{t('admin.orders.deliveryNotes')}</dt>
            <dd>{address.deliveryNotes}</dd>
          </div>
        ) : null}
      </dl>
      {order.deliveryAttempts.length > 0 ? (
        <>
          <h3>{t('admin.orders.attempts')}</h3>
          <ul className="plain-list">
            {order.deliveryAttempts.map((attempt) => (
              <li key={attempt.id}>
                <strong>#{attempt.number}</strong> {companies.find((company) => company.value === attempt.companyId)?.label ?? attempt.companyId} · {format(attempt.cost)} · <Badge tone={attempt.outcome === 'DELIVERED' ? 'good' : attempt.outcome === 'FAILED' ? 'bad' : 'info'}>{t(`admin.orders.outcome.${attempt.outcome}` as MessageKey)}</Badge>
                {attempt.trackingNumber ? <> · <bdi>{attempt.trackingNumber}</bdi></> : null}
                {attempt.personName ? <> · {attempt.personName} <bdi>{attempt.personPhone}</bdi></> : null}
                <small className="muted"> {date(attempt.createdAt, true)}</small>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

function Timeline({ order }: { order: Order }) {
  const { t, date } = useLocale();
  return (
    <section className="panel" aria-labelledby="order-timeline">
      <h2 id="order-timeline">{t('admin.orders.timeline')}</h2>
      <ol className="ui-timeline">
        {[...order.timeline].reverse().map((entry) => (
          <li key={entry.id}>
            <span>
              <Badge>{t(`admin.orders.kind.${entry.kind}` as MessageKey)}</Badge> {entry.from ? <>{t(`admin.status.${entry.from}` as MessageKey)} → </> : null}
              <strong>{t(`admin.status.${entry.to}` as MessageKey)}</strong>
            </span>
            {entry.reason || entry.note ? <span>{entry.reason ?? entry.note}</span> : null}
            <small className="muted">
              {t(`admin.orders.actor.${entry.actor.type}` as MessageKey)} · {date(entry.at, true)}
            </small>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Notes({ order, reload }: { order: Order; reload: () => void }) {
  const { t } = useLocale();
  const gateway = useGateway();
  const toast = useToast();
  const errorText = useErrorText();
  const [value, setValue] = useState(order.notes);
  return (
    <section className="panel" aria-labelledby="order-notes">
      <h2 id="order-notes">{t('admin.orders.notes')}</h2>
      <form
        className="stack"
        onSubmit={async (event) => {
          event.preventDefault();
          try {
            await gateway.send('PATCH', `/orders/${order.id}/notes`, { notes: value });
            toast.success(t('admin.common.saved'));
            reload();
          } catch (error) {
            toast.error(errorText(error));
          }
        }}
      >
        <label className="sr-only" htmlFor="order-notes-field">
          {t('admin.orders.notes')}
        </label>
        <textarea id="order-notes-field" rows={4} value={value} onChange={(event) => setValue(event.target.value)} />
        <div>
          <Button type="submit">{t('admin.common.save')}</Button>
        </div>
      </form>
    </section>
  );
}

function Refunds({ order }: { order: Order }) {
  const { t, money: format, date } = useLocale();
  return (
    <section className="panel" aria-labelledby="order-refunds">
      <h2 id="order-refunds">{t('admin.orders.refunds')}</h2>
      {order.refunds.length === 0 ? (
        <p className="muted">{t('admin.orders.noRefunds')}</p>
      ) : (
        <ul className="plain-list">
          {order.refunds.map((refund) => (
            <li key={refund.id}>
              <strong className="num">{format(refund.amount)}</strong>
              {refund.supplierRefund ? <> · {t('admin.orders.supplierRefund')}: <span className="num">{format(refund.supplierRefund)}</span></> : null}
              {refund.note ? <> · {refund.note}</> : null}
              <small className="muted"> {date(refund.at, true)}</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function OrderView({ order, reload }: { order: Order; reload: () => void }) {
  const { t, href, date, text } = useLocale();
  const gateway = useGateway();
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const companies = useOptions<S['AdminDeliveryCompany']>('/delivery-companies', (company) => ({ value: company.id, label: company.name }), { isActive: 'true' });
  const suppliers = useOptions<S['AdminSupplier']>('/suppliers', (supplier) => ({ value: supplier.id, label: supplier.name }));
  const supplierName = (id: string) => suppliers.find((supplier) => supplier.value === id)?.label ?? id;
  const done = () => {
    toast.success(t('admin.orders.updated'));
    reload();
  };
  const send = (method: 'POST' | 'PATCH', path: string) => async (body: Values) => {
    await gateway.send(method, `/orders/${order.id}${path}`, body);
    done();
  };
  const flow = FLOW[order.status];
  return (
    <div className="stack">
      <div className="order-layout">
        <div className="order-side">
        <section className="panel" aria-labelledby="order-actions">
          <h2 id="order-actions">{t('admin.orders.actions')}</h2>
          <dl className="facts">
            <div className="facts__row">
              <dt>{t('admin.orders.customer')}</dt>
              <dd>
                <Link href={href(`/customers/${order.customerId}`)}>{order.customerName ?? order.customerId}</Link>
                {order.customerPhone ? <small> <bdi>{order.customerPhone}</bdi></small> : null}
              </dd>
            </div>
            <div className="facts__row">
              <dt>{t('admin.orders.area')}</dt>
              <dd>{order.deliveryAreaName ? [text(order.deliveryAreaName), order.deliveryCityName ? text(order.deliveryCityName) : null].filter(Boolean).join(', ') : t('admin.common.dash')}</dd>
            </div>
            <div className="facts__row">
              <dt>{t('admin.orders.created')}</dt>
              <dd>{date(order.createdAt, true)}</dd>
            </div>
            {order.returnKind ? (
              <div className="facts__row">
                <dt>{t('admin.orders.returnKind')}</dt>
                <dd>{t(`admin.orders.returnKinds.${order.returnKind}` as MessageKey)}</dd>
              </div>
            ) : null}
          </dl>
          <div className="actions">
            {flow.map((action) => (
              <Button key={action.to} variant={action.tone === 'primary' ? 'primary' : action.tone === 'danger' ? 'danger' : undefined} onClick={() => setDialog({ kind: 'transition', action })}>
                {t('admin.orders.moveTo', { status: t(`admin.status.${action.to}` as MessageKey) })}
              </Button>
            ))}
            {canSwitchSupplier(order.status) ? <Button onClick={() => setDialog({ kind: 'switch' })}>{t('admin.orders.switchSupplier')}</Button> : null}
            {canEditShipment(order.status) ? <Button onClick={() => setDialog({ kind: 'shipment' })}>{t('admin.orders.editShipment')}</Button> : null}
            {canRefund(order.status) ? <Button onClick={() => setDialog({ kind: 'refund' })}>{t('admin.orders.recordRefund')}</Button> : null}
            <Button onClick={() => setDialog({ kind: 'correct' })}>{t('admin.orders.correct')}</Button>
          </div>
          {flow.length === 0 ? <p className="muted">{t('admin.orders.noActions')}</p> : null}
        </section>
        <section className="panel" aria-labelledby="order-suppliers">
          <h2 id="order-suppliers">{t('admin.orders.suppliers')}</h2>
          <ul className="plain-list">
            {order.suppliers.map((entry) => {
              const next = nextSupplierStep(entry.status);
              return (
                <li key={entry.supplierId}>
                  <Link href={href(`/suppliers/${entry.supplierId}`)}>{supplierName(entry.supplierId)}</Link> <Badge>{entry.status ? t(`admin.orders.supplierStatus.${entry.status}` as MessageKey) : t('admin.common.none')}</Badge>
                  {next && order.status !== 'NEW' && order.status !== 'CONFIRMED' ? (
                    <span className="actions">
                      <Button onClick={() => setDialog({ kind: 'supplier', supplierId: entry.supplierId, status: next })}>{t(`admin.orders.supplierStep.${next}` as MessageKey)}</Button>
                      <Button onClick={() => setDialog({ kind: 'supplier', supplierId: entry.supplierId, status: 'DECLINED' })}>{t('admin.orders.supplierStep.DECLINED')}</Button>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
        <Money order={order} />
        <Delivery order={order} companies={companies} />
        <Refunds order={order} />
        </div>
        <div className="order-main">
          <Items order={order} />
          <Timeline order={order} />
          <Notes order={order} reload={reload} />
        </div>
      </div>
      {dialog?.kind === 'transition' ? (
        <FormDialog
          title={t('admin.orders.moveTo', { status: t(`admin.status.${dialog.action.to}` as MessageKey) })}
          fields={requirementFields(dialog.action.requires, companies, dialog.action.to)}
          message={dialog.action.requires.length === 0 && dialog.action.to !== 'RETURNED' ? t('admin.orders.confirmMove') : undefined}
          submitLabel={t('admin.common.confirm')}
          danger={dialog.action.tone === 'danger'}
          onClose={() => setDialog(null)}
          onSubmit={(body) => send('POST', '/transition')({ to: dialog.action.to, ...body })}
        />
      ) : null}
      {dialog?.kind === 'supplier' ? (
        <FormDialog
          title={t(`admin.orders.supplierStep.${dialog.status}` as MessageKey)}
          fields={[]}
          message={`${supplierName(dialog.supplierId)}: ${t('admin.orders.confirmMove')}`}
          danger={dialog.status === 'DECLINED'}
          onClose={() => setDialog(null)}
          onSubmit={async () => {
            await gateway.send('PATCH', `/orders/${order.id}/suppliers/${dialog.supplierId}`, { status: dialog.status });
            done();
          }}
        />
      ) : null}
      {dialog?.kind === 'switch' ? <SwitchDialog order={order} onDone={reload} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === 'refund' ? (
        <FormDialog
          title={t('admin.orders.recordRefund')}
          fields={[
            money('amount', 'admin.orders.refundAmount'),
            money('supplierRefund', 'admin.orders.supplierRefund', false),
            { name: 'supplierId', kind: 'select', label: 'admin.orders.supplier', options: suppliers },
            { name: 'note', kind: 'textarea', label: 'admin.orders.note' },
          ]}
          submitLabel={t('admin.common.save')}
          onClose={() => setDialog(null)}
          onSubmit={send('POST', '/refunds')}
        />
      ) : null}
      {dialog?.kind === 'shipment' ? (
        <FormDialog
          title={t('admin.orders.editShipment')}
          fields={[money('cost', 'admin.orders.cost', false), { name: 'trackingNumber', kind: 'text', label: 'admin.orders.tracking' }, { name: 'personName', kind: 'text', label: 'admin.orders.personName' }, { name: 'personPhone', kind: 'tel', label: 'admin.orders.personPhone' }]}
          mode="update"
          submitLabel={t('admin.common.save')}
          onClose={() => setDialog(null)}
          onSubmit={send('PATCH', '/shipment')}
        />
      ) : null}
      {dialog?.kind === 'correct' ? (
        <FormDialog
          title={t('admin.orders.correct')}
          fields={[{ name: 'reason', kind: 'textarea', label: 'admin.common.reason', rule: { required: true } }, { name: 'notify', kind: 'checkbox', label: 'admin.orders.correctNotify' }]}
          message={t('admin.orders.correctHint')}
          submitLabel={t('admin.common.confirm')}
          danger
          onClose={() => setDialog(null)}
          onSubmit={send('POST', '/correct-status')}
        />
      ) : null}
    </div>
  );
}

export function OrderDetailScreen({ id }: { id: string }) {
  const { t, href } = useLocale();
  const gateway = useGateway();
  const state = useAsync(() => gateway.get<Order>(`/orders/${id}`), [id]);
  return (
    <>
      <PageHeader
        title={state.data?.orderNumber ?? id}
        back={{ href: href('/orders'), label: t('admin.nav.orders') }}
        meta={state.data ? <StatusBadge status={state.data.status} /> : undefined}
      />
      <AsyncView state={state} rows={8}>
        {(order) => <OrderView order={order} reload={state.reload} />}
      </AsyncView>
    </>
  );
}
