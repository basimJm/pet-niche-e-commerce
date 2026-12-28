'use client';
import Link from 'next/link';
import type { AdminComponents } from '@niche/api-client';
import { useLocale } from '../context';
import { DataList, type Column } from '../kit/DataTable';
import { useOptions } from '../kit/options';
import { Badge, PageHeader, type Tone } from '../kit/states';
import { Thumb } from './crud';

type Product = AdminComponents['schemas']['AdminProduct'];
export type ProductStatus = Product['status'];

export const PRODUCT_STATUSES: readonly ProductStatus[] = ['draft', 'active', 'out_of_stock', 'archived'];
const TONES: Record<ProductStatus, Tone> = { draft: 'neutral', active: 'good', out_of_stock: 'warn', archived: 'neutral' };

export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  const { t } = useLocale();
  return <Badge tone={TONES[status]}>{t(`admin.products.status.${status}`)}</Badge>;
}

export function ProductsScreen() {
  const { t, text, money, href } = useLocale();
  const categories = useOptions<AdminComponents['schemas']['AdminCategory']>('/categories', (category, localized) => ({ value: category.id, label: localized(category.name) }));
  const columns: Column<Product>[] = [
    { key: 'image', header: 'admin.catalog.image', render: (row) => <Thumb media={row.images[0]} /> },
    { key: 'name', header: 'admin.common.name', sort: 'name', render: (row) => <Link href={href(`/products/${row.id}`)}>{text(row.name)}</Link> },
    { key: 'price', header: 'admin.products.price', sort: 'price', render: (row) => <span className="num">{money(row.discountActive ? row.salePrice : row.price)}</span> },
    { key: 'stock', header: 'admin.products.stock', render: (row) => <span className="num">{row.totalQuantity}</span> },
    { key: 'status', header: 'admin.common.status', render: (row) => <ProductStatusBadge status={row.status} /> },
    { key: 'createdAt', header: 'admin.common.date', sort: 'createdAt', render: (row) => <bdi>{row.createdAt.slice(0, 10)}</bdi> },
  ];
  const create = (
    <Link className="ui-button" data-variant="primary" href={href('/products/new')}>
      {t('admin.products.newProduct')}
    </Link>
  );
  return (
    <>
      <PageHeader title={t('admin.nav.products')} actions={create} />
      <DataList<Product>
        path="/products"
        columns={columns}
        rowKey={(row) => row.id}
        caption={t('admin.nav.products')}
        sort="-createdAt"
        searchable
        emptyAction={create}
        filters={[
          { name: 'status', label: 'admin.common.status', options: PRODUCT_STATUSES.map((value) => ({ value, label: t(`admin.products.status.${value}`) })) },
          { name: 'categoryId', label: 'admin.products.category', options: categories },
          { name: 'availability', label: 'admin.products.availability', options: [{ value: 'in_stock', label: t('admin.products.inStock') }, { value: 'out', label: t('admin.products.noStock') }] },
          { name: 'isRecommended', label: 'admin.products.recommended', options: [{ value: 'true', label: t('admin.common.yes') }, { value: 'false', label: t('admin.common.no') }] },
        ]}
        actions={(row) => (
          <Link className="ui-button" href={href(`/products/${row.id}`)} aria-label={`${t('admin.common.edit')} ${text(row.name)}`}>
            {t('admin.common.edit')}
          </Link>
        )}
      />
    </>
  );
}
