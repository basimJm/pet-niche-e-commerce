'use client';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { AdminComponents } from '@niche/api-client';
import { Button } from '@niche/ui';
import type { FieldSpec, Values } from '../../domain/form';
import { ui } from '../../infrastructure/config';
import { useGateway, useLocale, useToast } from '../context';
import { DataList, type Column } from '../kit/DataTable';
import { FormDialog } from '../kit/Form';
import { useOptions } from '../kit/options';
import { AsyncView, PageHeader } from '../kit/states';
import { useAsync } from '../kit/useAsync';
import { SettledAmount, StateBadge } from './ledger';
import { ActiveBadge } from './crud';
import { ProductStatusBadge, type ProductStatus } from './ProductsScreen';

type S = AdminComponents['schemas'];

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="facts">
      {rows.map(([label, value]) => (
        <div key={label} className="facts__row">
          <dt>{label}</dt>
          <dd>{value ?? '–'}</dd>
        </div>
      ))}
    </dl>
  );
}

const digits = (phone: string) => phone.replace(/\D/g, '');

export function SupplierDetailScreen({ id }: { id: string }) {
  const { t, money, number, text, href } = useLocale();
  const gateway = useGateway();
  const state = useAsync(() => gateway.get<S['AdminSupplierDetail']>(`/suppliers/${id}`), [id]);
  const products: Column<S['AdminSupplierProduct']>[] = [
    { key: 'name', header: 'admin.common.name', render: (row) => <Link href={href(`/products/${row.id}`)}>{text(row.name)}</Link> },
    { key: 'status', header: 'admin.common.status', render: (row) => <ProductStatusBadge status={row.status as ProductStatus} /> },
    { key: 'price', header: 'admin.products.price', render: (row) => <span className="num">{money(row.price)}</span> },
    { key: 'cost', header: 'admin.products.supplierCost', render: (row) => <span className="num">{money(row.supplierCost)}</span> },
    { key: 'stock', header: 'admin.products.stock', render: (row) => <span className="num">{row.stock}</span> },
  ];
  const payments: Column<S['AdminSupplierPayable']>[] = [
    { key: 'order', header: 'admin.orders.number', render: (row) => <Link href={href(`/orders/${row.orderId}`)}><bdi>{row.orderNumber}</bdi></Link> },
    { key: 'due', header: 'admin.finance.amountDue', render: (row) => <span className="num">{money(row.amountDue)}</span> },
    { key: 'status', header: 'admin.common.status', render: (row) => <StateBadge state={row.status} /> },
    { key: 'paid', header: 'admin.finance.paidAmount', render: (row) => <SettledAmount value={row.paidAmount} /> },
  ];
  return (
    <AsyncView state={state}>
      {(supplier) => (
        <>
          <PageHeader title={supplier.name} back={{ href: href('/suppliers'), label: t('admin.nav.suppliers') }} actions={<ActiveBadge active={supplier.isActive} />} />
          <div className="detail">
            <section className="panel" aria-labelledby="supplier-info">
              <h2 id="supplier-info">{t('admin.partners.info')}</h2>
              <Facts
                rows={[
                  [t('admin.partners.company'), supplier.company],
                  [t('admin.partners.contact'), supplier.contactPerson],
                  [t('admin.common.phone'), supplier.phone ? <bdi>{supplier.phone}</bdi> : null],
                  [
                    t('admin.partners.whatsapp'),
                    supplier.whatsapp ? (
                      <a href={`${ui.whatsappUrl}${digits(supplier.whatsapp)}`} target="_blank" rel="noopener noreferrer">
                        <bdi>{supplier.whatsapp}</bdi>
                      </a>
                    ) : null,
                  ],
                  [t('admin.common.email'), supplier.email],
                  [t('admin.partners.address'), supplier.address],
                  [t('admin.partners.notes'), supplier.notes || null],
                ]}
              />
            </section>
            <section className="panel" aria-labelledby="supplier-money">
              <h2 id="supplier-money">{t('admin.partners.balances')}</h2>
              <Facts
                rows={[
                  [t('admin.partners.outstanding'), `${money(supplier.outstanding.amount)} (${t('admin.partners.orderCount', { count: number(supplier.outstanding.orders) })})`],
                  [t('admin.partners.paid'), `${money(supplier.paid.amount)} (${t('admin.partners.orderCount', { count: number(supplier.paid.orders) })})`],
                ]}
              />
              <p>
                <Link href={href('/finance')}>{t('admin.partners.toFinance')}</Link>
              </p>
            </section>
            <section className="panel" aria-labelledby="supplier-performance">
              <h2 id="supplier-performance">{t('admin.partners.performance')}</h2>
              <Facts
                rows={[
                  [t('admin.partners.orders'), number(supplier.performance.orders)],
                  [t('admin.partners.delivered'), number(supplier.performance.delivered)],
                  [t('admin.partners.problemOrders'), number(supplier.performance.problemOrders)],
                  [t('admin.partners.problemRate'), `${number(Math.round(supplier.performance.problemRate * 100))}%`],
                  [t('admin.partners.productsTotal'), `${number(supplier.products.total)} / ${number(supplier.products.active)} ${t('admin.products.status.active')} / ${number(supplier.products.outOfStock)} ${t('admin.products.status.out_of_stock')}`],
                ]}
              />
            </section>
            <section className="panel panel--wide" aria-labelledby="supplier-products">
              <h2 id="supplier-products">{t('admin.nav.products')}</h2>
              <DataList<S['AdminSupplierProduct']> path={`/suppliers/${id}/products`} columns={products} rowKey={(row) => row.id} caption={t('admin.nav.products')} />
            </section>
            <section className="panel panel--wide" aria-labelledby="supplier-payments">
              <h2 id="supplier-payments">{t('admin.partners.payments')}</h2>
              <DataList<S['AdminSupplierPayable']>
                path={`/suppliers/${id}/payments`}
                columns={payments}
                rowKey={(row) => `${row.orderId}:${row.supplierId}`}
                caption={t('admin.partners.payments')}
                filters={[{ name: 'status', label: 'admin.common.status', options: (['PENDING', 'SETTLED'] as const).map((value) => ({ value, label: t(`admin.finance.state.${value}`) })) }]}
              />
            </section>
          </div>
        </>
      )}
    </AsyncView>
  );
}

type Dialog = { kind: 'zone'; areaId: string | null } | { kind: 'remove'; areaId: string } | null;

export function CompanyDetailScreen({ id }: { id: string }) {
  const { t, money, number, text, date, href } = useLocale();
  const gateway = useGateway();
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const areas = useOptions<S['AdminArea']>('/locations/areas', (area) => ({ value: area.id, label: text(area.name) }));
  const state = useAsync(() => gateway.get<S['AdminDeliveryCompanyDetail']>(`/delivery-companies/${id}`), [id]);
  const areaName = (areaId: string) => areas.find((area) => area.value === areaId)?.label ?? areaId;
  const done = (message: string) => {
    toast.success(message);
    state.reload();
  };
  const settlements: Column<S['AdminDeliverySettlement']>[] = [
    { key: 'order', header: 'admin.orders.number', render: (row) => <Link href={href(`/orders/${row.orderId}`)}><bdi>{row.orderNumber}</bdi></Link> },
    { key: 'direction', header: 'admin.finance.direction', render: (row) => t(`admin.finance.direction${row.direction}`) },
    { key: 'expected', header: 'admin.finance.expected', render: (row) => <span className="num">{money(row.expected)}</span> },
    { key: 'status', header: 'admin.common.status', render: (row) => <StateBadge state={row.status} /> },
    { key: 'occurredAt', header: 'admin.common.date', render: (row) => date(row.occurredAt) },
  ];
  return (
    <AsyncView state={state}>
      {(company) => {
        const taken = new Set(company.zoneCosts.map((zone) => zone.areaId));
        const costField: FieldSpec = { name: 'cost', kind: 'money', label: 'admin.partners.zoneCost', rule: { required: true, min: 0 } };
        const editing = dialog?.kind === 'zone' ? company.zoneCosts.find((zone) => zone.areaId === dialog.areaId) : undefined;
        return (
          <>
            <PageHeader title={company.name} back={{ href: href('/delivery-companies'), label: t('admin.nav.delivery') }} actions={<ActiveBadge active={company.isActive} />} />
            <div className="detail">
              <section className="panel" aria-labelledby="company-info">
                <h2 id="company-info">{t('admin.partners.info')}</h2>
                <Facts
                  rows={[
                    [t('admin.partners.contact'), company.contactPerson],
                    [t('admin.common.phone'), company.phone ? <bdi>{company.phone}</bdi> : null],
                    [t('admin.common.email'), company.email],
                    [t('admin.partners.notes'), company.notes || null],
                  ]}
                />
              </section>
              <section className="panel" aria-labelledby="company-balance">
                <h2 id="company-balance">{t('admin.partners.balances')}</h2>
                <Facts
                  rows={[
                    [t('admin.partners.toReceive'), `${money(company.balance.amount)} (${number(company.balance.count)})`],
                    [t('admin.partners.toPay'), `${money(company.balance.payable)} (${number(company.balance.payableCount)})`],
                    [t('admin.partners.net'), money(company.balance.net)],
                  ]}
                />
                <p>
                  <Link href={href('/finance')}>{t('admin.partners.toFinance')}</Link>
                </p>
              </section>
              <section className="panel panel--wide" aria-labelledby="company-zones">
                <header className="panel__head">
                  <h2 id="company-zones">{t('admin.partners.zones')}</h2>
                  <Button onClick={() => setDialog({ kind: 'zone', areaId: null })}>{t('admin.partners.addZone')}</Button>
                </header>
                {company.zoneCosts.length === 0 ? <p className="muted">{t('admin.partners.noZones')}</p> : null}
                <ul className="plain-list">
                  {company.zoneCosts.map((zone) => (
                    <li key={zone.areaId} className="row-line">
                      <span>
                        {areaName(zone.areaId)} · <span className="num">{money(zone.cost)}</span>
                      </span>
                      <span>
                        <Button onClick={() => setDialog({ kind: 'zone', areaId: zone.areaId })} aria-label={`${t('admin.common.edit')} ${areaName(zone.areaId)}`}>
                          {t('admin.common.edit')}
                        </Button>
                        <Button onClick={() => setDialog({ kind: 'remove', areaId: zone.areaId })} aria-label={`${t('admin.common.remove')} ${areaName(zone.areaId)}`}>
                          {t('admin.common.remove')}
                        </Button>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="panel panel--wide" aria-labelledby="company-settlements">
                <h2 id="company-settlements">{t('admin.partners.settlements')}</h2>
                <DataList<S['AdminDeliverySettlement']>
                  path={`/delivery-companies/${id}/settlements`}
                  columns={settlements}
                  rowKey={(row) => `${row.orderId}:${row.attemptId}`}
                  caption={t('admin.partners.settlements')}
                  filters={[{ name: 'status', label: 'admin.common.status', options: (['PENDING', 'SETTLED'] as const).map((value) => ({ value, label: t(`admin.finance.state.${value}`) })) }]}
                />
              </section>
            </div>
            {dialog?.kind === 'zone' ? (
              <FormDialog
                title={t(dialog.areaId ? 'admin.partners.editZone' : 'admin.partners.addZone')}
                fields={dialog.areaId ? [costField] : [{ name: 'areaId', kind: 'select', label: 'admin.locations.areas', options: areas.filter((area) => !taken.has(area.value)), rule: { required: true } }, costField]}
                row={editing ?? null}
                mode={dialog.areaId ? 'update' : 'create'}
                onSubmit={async (body: Values) => {
                  await gateway.send('PUT', `/delivery-companies/${id}/zone-costs/${dialog.areaId ?? body.areaId}`, { cost: body.cost });
                  done(t('admin.common.saved'));
                }}
                onClose={() => setDialog(null)}
              />
            ) : null}
            {dialog?.kind === 'remove' ? (
              <FormDialog
                title={t('admin.common.remove')}
                fields={[]}
                message={t('admin.common.confirmDelete')}
                danger
                onSubmit={async () => {
                  await gateway.send('DELETE', `/delivery-companies/${id}/zone-costs/${dialog.areaId}`);
                  done(t('admin.common.deleted'));
                }}
                onClose={() => setDialog(null)}
              />
            ) : null}
          </>
        );
      }}
    </AsyncView>
  );
}
