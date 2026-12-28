'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { AdminComponents } from '@niche/api-client';
import { Button } from '@niche/ui';
import type { FieldSpec } from '../../domain/form';
import { recentRange, type DateRange } from '../../domain/range';
import { ui } from '../../infrastructure/config';
import { useGateway, useLocale, useToast } from '../context';
import { LineChart } from '../kit/Charts';
import { DataList, type Column } from '../kit/DataTable';
import { FormDialog } from '../kit/Form';
import { useOptions } from '../kit/options';
import { RangeForm } from '../kit/RangeForm';
import { AsyncView, PageHeader } from '../kit/states';
import { useAsync } from '../kit/useAsync';
import { SettledAmount, StateBadge } from './ledger';
import type { ListResult } from '../../application/ports';

type S = AdminComponents['schemas'];
type Payable = S['AdminFinanceSupplierPayable'];
type Settlement = S['AdminFinanceShipmentSettlement'];
type Bucket = 'day' | 'week' | 'month';

const BUCKETS: readonly Bucket[] = ['day', 'week', 'month'];
const STATES = ['PENDING', 'SETTLED'] as const;
const MONEY_ROWS = ['gross', 'discounts', 'netSales', 'refunds', 'supplierCost', 'supplierRefunds', 'shippingRevenue', 'deliveryCost', 'failedDeliveryLoss', 'profit'] as const;

/** The list endpoints add the open balance to `meta.pending` (not in the generated types yet). */
const pendingOf = (page: ListResult<unknown>): { count: number; amount: number } | null => (page.meta as { pending?: { count: number; amount: number } }).pending ?? null;

type Dialog =
  | { kind: 'pay'; row: Payable }
  | { kind: 'unpay'; row: Payable }
  | { kind: 'receive'; row: Settlement }
  | { kind: 'unreceive'; row: Settlement }
  | { kind: 'net' }
  | null;

const NOTE: FieldSpec = { name: 'note', kind: 'textarea', label: 'admin.partners.notes', rule: { maxLength: 500 } };
const AMOUNT: FieldSpec = { name: 'amount', kind: 'money', label: 'admin.finance.actualAmount', hint: 'admin.finance.amountHint', rule: { min: 0 } };

export function FinanceScreen() {
  const { t, money, number, date, href } = useLocale();
  const gateway = useGateway();
  const toast = useToast();
  const [range, setRange] = useState<DateRange>(() => recentRange(new Date(), ui.recentDays));
  const [bucket, setBucket] = useState<Bucket>('day');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [version, setVersion] = useState(0);
  const [supplierPending, setSupplierPending] = useState<ReturnType<typeof pendingOf>>(null);
  const [company, setCompany] = useState('');
  const suppliers = useOptions<S['AdminSupplier']>('/suppliers', (supplier) => ({ value: supplier.id, label: supplier.name }));
  const companies = useOptions<S['AdminDeliveryCompany']>('/delivery-companies', (item) => ({ value: item.id, label: item.name }));
  const query = useMemo(() => ({ from: range.from, to: range.to, bucket }), [range, bucket]);
  const report = useAsync(() => gateway.get<S['AdminFinanceReport']>('/finance/report', query), [query, version]);
  const label = (options: { value: string; label: string }[], id: string) => options.find((option) => option.value === id)?.label ?? id;
  const stateFilter = { name: 'status', label: 'admin.common.status' as const, options: STATES.map((value) => ({ value, label: t(`admin.finance.state.${value}`) })) };
  const refresh = () => setVersion((n) => n + 1);
  const done = (message: string) => {
    toast.success(message);
    refresh();
  };

  const payables: Column<Payable>[] = [
    { key: 'order', header: 'admin.orders.number', render: (row) => <Link href={href(`/orders/${row.orderId}`)}><bdi>{row.orderNumber}</bdi></Link> },
    { key: 'supplier', header: 'admin.products.supplier', render: (row) => label(suppliers, row.supplierId) },
    { key: 'deliveredAt', header: 'admin.finance.deliveredAt', render: (row) => date(row.deliveredAt) },
    { key: 'due', header: 'admin.finance.amountDue', render: (row) => <span className="num">{money(row.amountDue)}</span> },
    { key: 'status', header: 'admin.common.status', render: (row) => <StateBadge state={row.status} /> },
    { key: 'paid', header: 'admin.finance.paidAmount', render: (row) => <SettledAmount value={row.paidAmount} /> },
  ];
  const shipments: Column<Settlement>[] = [
    { key: 'order', header: 'admin.orders.number', render: (row) => <Link href={href(`/orders/${row.orderId}`)}><bdi>{row.orderNumber}</bdi></Link> },
    { key: 'company', header: 'admin.orders.company', render: (row) => label(companies, row.companyId) },
    { key: 'direction', header: 'admin.finance.direction', render: (row) => t(`admin.finance.direction${row.direction}`) },
    { key: 'expected', header: 'admin.finance.expected', render: (row) => <span className="num">{money(row.expected)}</span> },
    { key: 'status', header: 'admin.common.status', render: (row) => <StateBadge state={row.status} /> },
    { key: 'received', header: 'admin.finance.receivedAmount', render: (row) => <SettledAmount value={row.receivedAmount} /> },
  ];

  const rowButtons = (settled: boolean, open: () => void, undo: () => void, name: string) =>
    settled ? (
      <Button onClick={undo} aria-label={`${t('admin.finance.undo')} ${name}`}>
        {t('admin.finance.undo')}
      </Button>
    ) : (
      <Button variant="primary" onClick={open} aria-label={`${t('admin.finance.settle')} ${name}`}>
        {t('admin.finance.settle')}
      </Button>
    );

  return (
    <>
      <PageHeader title={t('admin.nav.finance')} />
      <RangeForm value={range} onApply={setRange} />
      <div className="toolbar">
        <label className="toolbar__filter">
          <span>{t('admin.finance.bucket')}</span>
          <select value={bucket} onChange={(event) => setBucket(event.target.value as Bucket)}>
            {BUCKETS.map((value) => (
              <option key={value} value={value}>
                {t(`admin.finance.bucket_${value}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <AsyncView state={report} rows={3}>
        {(data) => (
          <section aria-labelledby="finance-report">
            <h2 id="finance-report">{t('admin.finance.report')}</h2>
            <dl className="cards" aria-label={t('admin.finance.report')}>
              {MONEY_ROWS.map((key) => (
                <div key={key} className="card">
                  <dt>{t(`admin.finance.${key}`)}</dt>
                  <dd>{money(data.totals[key])}</dd>
                </div>
              ))}
              <div className="card">
                <dt>{t('admin.finance.deliveredOrders')}</dt>
                <dd>{number(data.deliveredOrders)}</dd>
              </div>
              <div className="card">
                <dt>{t('admin.finance.supplierPaymentsMade')}</dt>
                <dd>
                  {money(data.supplierPaymentsMade)}
                  <small>{t('admin.finance.pendingLine', { amount: money(data.pendingSupplierPayments.amount), count: number(data.pendingSupplierPayments.count) })}</small>
                </dd>
              </div>
              <div className="card">
                <dt>{t('admin.finance.deliverySettlements')}</dt>
                <dd>
                  {money(data.pendingDeliverySettlements.net)}
                  <small>{t('admin.finance.receivedPaid', { received: money(data.deliverySettlementsReceived), paid: money(data.deliverySettlementsPaid) })}</small>
                </dd>
              </div>
              <div className="card">
                <dt>{t('admin.finance.returns')}</dt>
                <dd>
                  {number(data.returns.afterDelivery.orders + data.returns.deliveryFailed.orders)}
                  <small>{t('admin.finance.returnsLine', { refunded: money(data.returns.afterDelivery.refunded), loss: money(data.returns.deliveryFailed.deliveryLoss) })}</small>
                </dd>
              </div>
            </dl>
            <LineChart
              title={t('admin.finance.profitOverTime')}
              tableLabel={t('admin.dashboard.showData')}
              format={money}
              series={[
                { name: t('admin.finance.profit'), tone: 0, points: data.series.map((point) => ({ label: date(point.date), value: point.profit })) },
                { name: t('admin.finance.netSales'), tone: 1, points: data.series.map((point) => ({ label: date(point.date), value: point.netSales })) },
              ]}
            />
          </section>
        )}
      </AsyncView>

      <section aria-labelledby="finance-suppliers">
        <h2 id="finance-suppliers">{t('admin.finance.supplierPayments')}</h2>
        {supplierPending ? <p className="muted">{t('admin.finance.pendingLine', { amount: money(supplierPending.amount), count: number(supplierPending.count) })}</p> : null}
        <DataList<Payable>
          path="/finance/supplier-payments"
          columns={payables}
          rowKey={(row) => `${row.orderId}:${row.supplierId}`}
          caption={t('admin.finance.supplierPayments')}
          version={version}
          filters={[stateFilter, { name: 'supplierId', label: 'admin.products.supplier', options: suppliers }]}
          onLoaded={(page) => setSupplierPending(pendingOf(page))}
          actions={(row) => rowButtons(row.status === 'SETTLED', () => setDialog({ kind: 'pay', row }), () => setDialog({ kind: 'unpay', row }), row.orderNumber)}
        />
      </section>

      <section aria-labelledby="finance-delivery">
        <header className="panel__head">
          <h2 id="finance-delivery">{t('admin.finance.deliverySettlements')}</h2>
          <div className="actions">
            <label className="toolbar__filter">
              <span>{t('admin.finance.netFor')}</span>
              <select value={company} onChange={(event) => setCompany(event.target.value)}>
                <option value="">{t('admin.common.none')}</option>
                {companies.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <Button disabled={!company} onClick={() => setDialog({ kind: 'net' })}>
              {t('admin.finance.netSettle')}
            </Button>
          </div>
        </header>
        <DataList<Settlement>
          path="/finance/delivery-settlements"
          columns={shipments}
          rowKey={(row) => `${row.orderId}:${row.attemptId}`}
          caption={t('admin.finance.deliverySettlements')}
          version={version}
          filters={[
            stateFilter,
            { name: 'companyId', label: 'admin.orders.company', options: companies },
            { name: 'direction', label: 'admin.finance.direction', options: [{ value: 'RECEIVE', label: t('admin.finance.directionRECEIVE') }, { value: 'PAY', label: t('admin.finance.directionPAY') }] },
          ]}
          actions={(row) => rowButtons(row.status === 'SETTLED', () => setDialog({ kind: 'receive', row }), () => setDialog({ kind: 'unreceive', row }), row.orderNumber)}
        />
      </section>

      {dialog?.kind === 'pay' ? (
        <FormDialog
          title={t('admin.finance.recordPayment')}
          message={t('admin.finance.payMessage', { amount: money(dialog.row.amountDue) })}
          fields={[AMOUNT, { name: 'reference', kind: 'text', label: 'admin.finance.reference', rule: { maxLength: 120 } }, NOTE]}
          onSubmit={async (body) => {
            await gateway.send('POST', `/finance/supplier-payments/${dialog.row.orderId}/${dialog.row.supplierId}`, body);
            done(t('admin.common.saved'));
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'unpay' ? (
        <FormDialog
          title={t('admin.finance.undo')}
          fields={[]}
          message={t('admin.finance.undoMessage')}
          danger
          onSubmit={async () => {
            await gateway.send('DELETE', `/finance/supplier-payments/${dialog.row.orderId}/${dialog.row.supplierId}`);
            done(t('admin.common.saved'));
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'receive' ? (
        <FormDialog
          title={t('admin.finance.recordSettlement')}
          message={t('admin.finance.settleMessage', { amount: money(dialog.row.expected) })}
          fields={[AMOUNT, NOTE]}
          onSubmit={async (body) => {
            await gateway.send('POST', `/finance/delivery-settlements/${dialog.row.orderId}/${dialog.row.attemptId}`, body);
            done(t('admin.common.saved'));
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'unreceive' ? (
        <FormDialog
          title={t('admin.finance.undo')}
          fields={[]}
          message={t('admin.finance.undoMessage')}
          danger
          onSubmit={async () => {
            await gateway.send('DELETE', `/finance/delivery-settlements/${dialog.row.orderId}/${dialog.row.attemptId}`);
            done(t('admin.common.saved'));
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'net' ? (
        <FormDialog
          title={t('admin.finance.netSettle')}
          message={t('admin.finance.netMessage', { company: label(companies, company) })}
          fields={[NOTE]}
          onSubmit={async (body) => {
            const result = await gateway.send<S['AdminFinanceNetSettlement']>('POST', `/finance/delivery-companies/${company}/net-settlement`, body);
            done(t('admin.finance.netDone', { shipments: number(result.shipments), failed: number(result.failedAttempts), net: money(result.net) }));
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}
