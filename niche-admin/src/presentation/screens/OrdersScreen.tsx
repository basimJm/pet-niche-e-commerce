'use client';
import Link from 'next/link';
import type { AdminComponents } from '@niche/api-client';
import { ORDER_STATUSES, statusTone, type OrderStatus } from '../../domain/order-flow';
import type { MessageKey } from '@/i18n';
import { useLocale } from '../context';
import type { Column } from '../kit/DataTable';
import { ui } from '../../infrastructure/config';
import { DataList } from '../kit/DataTable';
import { Badge, PageHeader } from '../kit/states';

type S = AdminComponents['schemas'];

export function StatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useLocale();
  return <Badge tone={statusTone(status)}>{t(`admin.status.${status}` as MessageKey)}</Badge>;
}

/** Columns shared by the orders list and the dashboard's recent orders. */
export function useOrderColumns(compact = false): Column<S['AdminOrderListItem']>[] {
  const { t, money, date, href, text } = useLocale();
  const all: Column<S['AdminOrderListItem']>[] = [
    { key: 'number', header: 'admin.orders.number', sort: 'orderNumber', render: (row) => <Link href={href(`/orders/${row.id}`)}><bdi>{row.orderNumber}</bdi></Link> },
    {
      key: 'customer',
      header: 'admin.orders.customer',
      render: (row) => (
        <Link className="cell-stack" href={href(`/customers/${row.customerId}`)}>
          <span>{row.customerName ?? row.customerId}</span>
          {row.customerPhone ? <small className="muted"><bdi>{row.customerPhone}</bdi></small> : null}
        </Link>
      ),
    },
    {
      key: 'area',
      header: 'admin.orders.area',
      render: (row) => (row.deliveryAreaName ? [text(row.deliveryAreaName), row.deliveryCityName ? text(row.deliveryCityName) : null].filter(Boolean).join(', ') : t('admin.common.dash')),
    },
    { key: 'status', header: 'admin.common.status', sort: 'status', render: (row) => <StatusBadge status={row.status} /> },
    { key: 'total', header: 'admin.common.total', sort: 'total', numeric: true, render: (row) => money(row.total) },
    { key: 'createdAt', header: 'admin.orders.created', sort: 'createdAt', render: (row) => date(row.createdAt, true) },
  ];
  return compact ? all.filter((column) => column.key !== 'area') : all;
}

/** Orders list: server-side search by number prefix, status filter, sorting and paging. */
export function OrdersScreen({ fixed, level = 1 }: { fixed?: Record<string, string>; level?: 1 | 2 } = {}) {
  const { t } = useLocale();
  const columns = useOrderColumns();
  return (
    <>
      <PageHeader title={t('admin.nav.orders')} level={level} />
      <DataList<S['AdminOrderListItem']>
        path="/orders"
        columns={columns}
        rowKey={(row) => row.id}
        caption={t('admin.nav.orders')}
        sort="-createdAt"
        searchable
        fixed={fixed}
        chips={fixed ? undefined : { filter: 'status', values: ui.orderChips }}
        filters={[{ name: 'status', label: 'admin.common.status', options: ORDER_STATUSES.map((status) => ({ value: status, label: t(`admin.status.${status}` as MessageKey) })) }]}
      />
    </>
  );
}
