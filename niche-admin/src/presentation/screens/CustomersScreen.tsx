'use client';
import Link from 'next/link';
import { useState } from 'react';
import type { AdminComponents } from '@niche/api-client';
import { Button } from '@niche/ui';
import type { FieldSpec } from '../../domain/form';
import { useGateway, useLocale, useToast } from '../context';
import { DataList, type Column } from '../kit/DataTable';
import { FormDialog, InlineForm } from '../kit/Form';
import { useOptions } from '../kit/options';
import { AsyncView, Badge, PageHeader } from '../kit/states';
import { useAsync } from '../kit/useAsync';
import { OrdersScreen } from './OrdersScreen';

type S = AdminComponents['schemas'];
type Customer = S['AdminCustomer'];

function StatusBadge({ status }: { status: Customer['status'] }) {
  const { t } = useLocale();
  return <Badge tone={status === 'active' ? 'good' : 'bad'}>{t(`admin.customers.status.${status}`)}</Badge>;
}

export function CustomersScreen() {
  const { t, date, href } = useLocale();
  const gateway = useGateway();
  const tags = useAsync(() => gateway.get<string[]>('/customers/tags'), []);
  const columns: Column<Customer>[] = [
    { key: 'name', header: 'admin.common.name', sort: 'firstName', render: (row) => <Link href={href(`/customers/${row.id}`)}>{`${row.firstName} ${row.lastName}`}</Link> },
    { key: 'phone', header: 'admin.common.phone', render: (row) => <bdi>{row.phone}</bdi> },
    { key: 'status', header: 'admin.common.status', render: (row) => <StatusBadge status={row.status} /> },
    { key: 'tags', header: 'admin.customers.tags', render: (row) => row.tags.join(', ') },
    { key: 'lastLoginAt', header: 'admin.customers.lastLogin', sort: 'lastLoginAt', render: (row) => (row.lastLoginAt ? date(row.lastLoginAt) : '–') },
    { key: 'createdAt', header: 'admin.customers.joined', sort: 'createdAt', render: (row) => date(row.createdAt) },
  ];
  return (
    <>
      <PageHeader title={t('admin.nav.customers')} />
      <DataList<Customer>
        path="/customers"
        columns={columns}
        rowKey={(row) => row.id}
        caption={t('admin.nav.customers')}
        sort="-createdAt"
        searchable
        filters={[{ name: 'tag', label: 'admin.customers.tags', options: (tags.data ?? []).map((tag) => ({ value: tag, label: tag })) }, { name: 'status', label: 'admin.common.status', options: [{ value: 'active', label: t('admin.customers.status.active') }, { value: 'blocked', label: t('admin.customers.status.blocked') }] }]}
        actions={(row) => (
          <Link className="ui-button" href={href(`/customers/${row.id}`)} aria-label={`${t('admin.customers.open')} ${row.firstName} ${row.lastName}`}>
            {t('admin.customers.open')}
          </Link>
        )}
      />
    </>
  );
}

const NOTES: FieldSpec[] = [{ name: 'notes', kind: 'textarea', label: 'admin.customers.notes', hint: 'admin.customers.notesHint', rule: { maxLength: 2000 } }];
const TAGS: FieldSpec[] = [{ name: 'tags', kind: 'tags', label: 'admin.customers.tags', hint: 'admin.common.tagsHint' }];
const REASON: FieldSpec[] = [{ name: 'reason', kind: 'textarea', label: 'admin.common.reason', rule: { maxLength: 500 } }];

export function CustomerDetailScreen({ id }: { id: string }) {
  const { t, date, text, href } = useLocale();
  const gateway = useGateway();
  const toast = useToast();
  const [dialog, setDialog] = useState(false);
  const cities = useOptions<S['AdminCity']>('/locations/cities', (city) => ({ value: city.id, label: text(city.name) }));
  const areas = useOptions<S['AdminArea']>('/locations/areas', (area) => ({ value: area.id, label: text(area.name) }));
  const state = useAsync(() => gateway.get<S['AdminCustomerDetail']>(`/customers/${id}`), [id]);
  const name = (id: string, list: { value: string; label: string }[]) => list.find((item) => item.value === id)?.label ?? id;
  const saved = async (action: Promise<unknown>) => {
    await action;
    toast.success(t('admin.common.saved'));
    state.reload();
  };
  return (
    <AsyncView state={state}>
      {(customer) => {
        const blocked = customer.status === 'blocked';
        return (
          <>
            <PageHeader
              title={`${customer.firstName} ${customer.lastName}`}
              back={{ href: href('/customers'), label: t('admin.nav.customers') }}
              actions={
                <>
                  <StatusBadge status={customer.status} />
                  <Button data-danger={blocked ? undefined : true} onClick={() => setDialog(true)}>
                    {t(blocked ? 'admin.customers.unblock' : 'admin.customers.block')}
                  </Button>
                </>
              }
            />
            <div className="detail">
              <section className="panel" aria-labelledby="customer-info">
                <h2 id="customer-info">{t('admin.customers.info')}</h2>
                <dl className="facts">
                  <div className="facts__row">
                    <dt>{t('admin.common.phone')}</dt>
                    <dd>
                      <bdi>{customer.phone}</bdi>
                    </dd>
                  </div>
                  <div className="facts__row">
                    <dt>{t('admin.customers.joined')}</dt>
                    <dd>{date(customer.createdAt)}</dd>
                  </div>
                  <div className="facts__row">
                    <dt>{t('admin.customers.lastLogin')}</dt>
                    <dd>{customer.lastLoginAt ? date(customer.lastLoginAt, true) : '–'}</dd>
                  </div>
                  {blocked ? (
                    <div className="facts__row">
                      <dt>{t('admin.customers.blockReason')}</dt>
                      <dd>{customer.blockReason ?? '–'}</dd>
                    </div>
                  ) : null}
                </dl>
              </section>
              <section className="panel" aria-labelledby="customer-notes">
                <h2 id="customer-notes">{t('admin.customers.notes')}</h2>
                <InlineForm key={customer.notes} fields={NOTES} row={customer} onSubmit={(body) => saved(gateway.send('PATCH', `/customers/${id}/notes`, { notes: body.notes ?? '' }))} />
              </section>
              <section className="panel" aria-labelledby="customer-tags">
                <h2 id="customer-tags">{t('admin.customers.tags')}</h2>
                <InlineForm key={customer.tags.join(',')} fields={TAGS} row={customer} onSubmit={(body) => saved(gateway.send('PATCH', `/customers/${id}/tags`, { tags: body.tags ?? [] }))} />
              </section>
              <section className="panel" aria-labelledby="customer-addresses">
                <h2 id="customer-addresses">{t('admin.customers.addresses')}</h2>
                {customer.addresses.length === 0 ? <p className="muted">{t('admin.customers.noAddresses')}</p> : null}
                <ul className="plain-list">
                  {customer.addresses.map((address) => (
                    <li key={address.id}>
                      <strong>{address.label ?? address.recipientName}</strong> {address.isDefault ? <Badge tone="info">{t('admin.customers.default')}</Badge> : null}
                      <br />
                      <small className="muted">
                        {name(address.cityId, cities)}, {name(address.areaId, areas)}, {address.street}
                      </small>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="panel panel--wide" aria-label={t('admin.nav.orders')}>
                <OrdersScreen fixed={{ customerId: id }} level={2} />
              </section>
            </div>
            {dialog ? (
              <FormDialog
                title={t(blocked ? 'admin.customers.unblock' : 'admin.customers.block')}
                fields={blocked ? [] : REASON}
                message={t(blocked ? 'admin.customers.unblockConfirm' : 'admin.customers.blockConfirm')}
                danger={!blocked}
                onSubmit={(body) => saved(gateway.send('POST', `/customers/${id}/${blocked ? 'unblock' : 'block'}`, blocked ? undefined : body))}
                onClose={() => setDialog(false)}
              />
            ) : null}
          </>
        );
      }}
    </AsyncView>
  );
}
