'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { AdminComponents } from '@niche/api-client';
import type { MessageKey } from '@/i18n';
import { recentRange, type DateRange } from '../../domain/range';
import { ui } from '../../infrastructure/config';
import { useGateway, useLocale } from '../context';
import { Stat } from '@niche/ui';
import { BarList, LineChart, Sparkline } from '../kit/Charts';
import { DataTable } from '../kit/DataTable';
import { RangeForm } from '../kit/RangeForm';
import { AsyncView, EmptyState, PageHeader } from '../kit/states';
import { useAsync } from '../kit/useAsync';
import { useOrderColumns } from './OrdersScreen';

type S = AdminComponents['schemas'];

function Kpi({ label, value, note, spark }: { label: string; value: string; note?: string; spark?: number[] }) {
  return (
    <div className="kpi" role="listitem">
      <Stat label={label} value={value} delta={note} />
      {spark ? <Sparkline values={spark} /> : null}
    </div>
  );
}

export function RecentOrders() {
  const { t, href } = useLocale();
  const gateway = useGateway();
  const columns = useOrderColumns(true);
  const state = useAsync(() => gateway.list<S['AdminOrderListItem']>('/orders', { limit: ui.recentOrders, sort: '-createdAt' }), []);
  return (
    <section className="block" aria-labelledby="dash-recent">
      <div className="block__head">
        <h2 id="dash-recent">{t('admin.dashboard.recentOrders')}</h2>
        <Link href={href('/orders')}>{t('admin.dashboard.viewAll')}</Link>
      </div>
      <AsyncView state={state} rows={5}>
        {(page) => (page.items.length === 0 ? <EmptyState /> : <DataTable rows={page.items} columns={columns} rowKey={(row) => row.id} sort={null} caption={t('admin.dashboard.recentOrders')} />)}
      </AsyncView>
    </section>
  );
}

export function Attention({ cards }: { cards: S['AdminDashboardCards'] }) {
  const { t, href, money, number } = useLocale();
  const items = [
    cards.orders.pending > 0 ? { id: 'new', href: href('/orders?status=NEW'), label: t('admin.dashboard.newOrders'), value: number(cards.orders.pending) } : null,
    cards.pendingSupplierPayments.count > 0 ? { id: 'suppliers', href: href('/finance'), label: t('admin.dashboard.supplierPayments'), value: money(cards.pendingSupplierPayments.amount) } : null,
    cards.pendingDeliverySettlements.count > 0 ? { id: 'delivery', href: href('/finance'), label: t('admin.dashboard.deliverySettlements'), value: money(cards.pendingDeliverySettlements.net) } : null,
  ].filter((item) => item !== null);
  return (
    <section className="block" aria-labelledby="dash-attention">
      <div className="block__head">
        <h2 id="dash-attention">{t('admin.dashboard.attention')}</h2>
      </div>
      {items.length === 0 ? (
        <p className="muted">{t('admin.dashboard.allClear')}</p>
      ) : (
        <ul className="attention">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={item.href}>
                <span>{item.label}</span>
                <strong className="num">{item.value}</strong>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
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
      <PageHeader title={t('admin.dashboard.title')} actions={<RangeForm value={range} onApply={setRange} />} />
      <AsyncView state={cards} rows={2}>
        {(data) =>
          data.orders.total === 0 && data.revenue === 0 ? (
            <EmptyState title={t('admin.dashboard.empty')} />
          ) : (
            <>
            <div className="kpis" role="list" aria-label={t('admin.dashboard.cards')}>
              <Kpi label={t('admin.dashboard.revenue')} value={money(data.revenue)} spark={charts.data?.revenueOverTime.map((p) => p.revenue)} />
              <Kpi label={t('admin.dashboard.netProfit')} value={money(data.netProfit)} spark={charts.data?.profitVsSupplierCost.map((p) => p.profit)} />
              <Kpi label={t('admin.dashboard.ordersTotal')} value={number(data.orders.total)} note={`${t('admin.dashboard.delivered')}: ${number(data.orders.delivered)}`} spark={charts.data?.ordersOverTime.map((p) => p.orders)} />
              <Kpi label={t('admin.dashboard.pending')} value={number(data.orders.pending)} note={`${t('admin.dashboard.inDelivery')}: ${number(data.orders.inDelivery)}`} />
            </div>
            <div className="dash">
              <RecentOrders />
              <Attention cards={data} />
            </div>
            </>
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
