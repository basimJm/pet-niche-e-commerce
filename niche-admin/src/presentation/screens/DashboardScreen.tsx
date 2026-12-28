'use client';
import { useMemo, useState } from 'react';
import type { AdminComponents } from '@niche/api-client';
import type { MessageKey } from '@/i18n';
import { recentRange, type DateRange } from '../../domain/range';
import { ui } from '../../infrastructure/config';
import { useGateway, useLocale } from '../context';
import { BarList, LineChart } from '../kit/Charts';
import { RangeForm } from '../kit/RangeForm';
import { AsyncView, EmptyState, PageHeader } from '../kit/states';
import { useAsync } from '../kit/useAsync';

type S = AdminComponents['schemas'];

function Card({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="card">
      <dt>{label}</dt>
      <dd>
        {value}
        {note ? <small>{note}</small> : null}
      </dd>
    </div>
  );
}

export function DashboardScreen() {
  const { t, money, number, text, date } = useLocale();
  const gateway = useGateway();
  const [range, setRange] = useState<DateRange>(() => recentRange(new Date(), ui.recentDays));
  const query = useMemo(() => ({ from: range.from, to: range.to }), [range]);
  const cards = useAsync(() => gateway.get<S['AdminDashboardCards']>('/dashboard/cards', query), [query]);
  const charts = useAsync(() => gateway.get<S['AdminDashboardCharts']>('/dashboard/charts', query), [query]);
  const top = (list: { quantity: number; netSales: number; name: { ar: string; en: string } }[]) =>
    list.slice(0, ui.maxChartRows).map((row) => ({ label: text(row.name), value: row.netSales }));

  return (
    <>
      <PageHeader title={t('admin.dashboard.title')} />
      <RangeForm value={range} onApply={setRange} />
      <AsyncView state={cards} rows={2}>
        {(data) =>
          data.orders.total === 0 && data.revenue === 0 ? (
            <EmptyState title={t('admin.dashboard.empty')} />
          ) : (
            <dl className="cards" aria-label={t('admin.dashboard.cards')}>
              <Card label={t('admin.dashboard.revenue')} value={money(data.revenue)} />
              <Card label={t('admin.dashboard.netProfit')} value={money(data.netProfit)} />
              <Card label={t('admin.dashboard.ordersTotal')} value={number(data.orders.total)} note={`${t('admin.dashboard.delivered')}: ${number(data.orders.delivered)}`} />
              <Card label={t('admin.dashboard.pending')} value={number(data.orders.pending)} note={`${t('admin.dashboard.inDelivery')}: ${number(data.orders.inDelivery)}`} />
              <Card label={t('admin.dashboard.supplierPayments')} value={money(data.pendingSupplierPayments.amount)} note={t('admin.dashboard.count', { count: number(data.pendingSupplierPayments.count) })} />
              <Card label={t('admin.dashboard.deliverySettlements')} value={money(data.pendingDeliverySettlements.net)} note={t('admin.dashboard.count', { count: number(data.pendingDeliverySettlements.count) })} />
            </dl>
          )
        }
      </AsyncView>
      <AsyncView state={charts} rows={3}>
        {(data) => {
          const statusLabel = (status: string) => t(`admin.status.${status}` as MessageKey);
          const day = (iso: string) => date(iso);
          return (
            <div className="charts">
              <LineChart title={t('admin.dashboard.revenueOverTime')} tableLabel={t('admin.dashboard.showData')} format={money} series={[{ name: t('admin.dashboard.revenue'), tone: 0, points: data.revenueOverTime.map((p) => ({ label: day(p.date), value: p.revenue })) }]} />
              <LineChart title={t('admin.dashboard.ordersOverTime')} tableLabel={t('admin.dashboard.showData')} format={number} series={[{ name: t('admin.dashboard.ordersTotal'), tone: 0, points: data.ordersOverTime.map((p) => ({ label: day(p.date), value: p.orders })) }]} />
              <LineChart
                title={t('admin.dashboard.profitVsCost')}
                tableLabel={t('admin.dashboard.showData')}
                format={money}
                series={[
                  { name: t('admin.dashboard.profit'), tone: 0, points: data.profitVsSupplierCost.map((p) => ({ label: day(p.date), value: p.profit })) },
                  { name: t('admin.dashboard.supplierCost'), tone: 1, points: data.profitVsSupplierCost.map((p) => ({ label: day(p.date), value: p.supplierCost })) },
                ]}
              />
              <BarList title={t('admin.dashboard.salesByProduct')} format={money} points={top(data.salesByProduct)} />
              <BarList title={t('admin.dashboard.salesByCategory')} format={money} points={top(data.salesByCategory)} />
              <BarList title={t('admin.dashboard.ordersByStatus')} format={number} points={data.ordersByStatus.map((row) => ({ label: statusLabel(row.status), value: row.count }))} />
            </div>
          );
        }}
      </AsyncView>
    </>
  );
}
