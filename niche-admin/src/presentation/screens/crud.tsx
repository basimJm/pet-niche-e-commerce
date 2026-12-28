'use client';
import Link from 'next/link';
import type { AdminComponents } from '@niche/api-client';
import type { FieldSpec, Option } from '../../domain/form';
import { thumbUrl, type MediaLike } from '../../domain/media';
import { useLocale } from '../context';
import { CrudScreen, type CrudConfig } from '../kit/CrudScreen';
import type { Column } from '../kit/DataTable';
import { useOptions } from '../kit/options';
import { Badge, PageHeader } from '../kit/states';

type S = AdminComponents['schemas'];

const ACTIVE_FILTER = (t: ReturnType<typeof useLocale>['t']) => ({ name: 'isActive', label: 'admin.common.status' as const, options: [{ value: 'true', label: t('admin.common.active') }, { value: 'false', label: t('admin.common.inactive') }] });

/** Select choices for uploaded images: the id is all an admin has to tell them apart, plus the size. */
export function useImageOptions(): Option[] {
  return useOptions<S['AdminMedia']>('/media', (media) => ({ value: media.id, label: media.id }), { kind: 'image' });
}

export function ActiveBadge({ active }: { active: boolean }) {
  const { t } = useLocale();
  return <Badge tone={active ? 'good' : 'neutral'}>{active ? t('admin.common.active') : t('admin.common.inactive')}</Badge>;
}

export function Thumb({ media }: { media: MediaLike | null | undefined }) {
  const url = thumbUrl(media);
  return url ? <img className="thumb" src={url} alt="" width={40} height={40} loading="lazy" /> : null;
}

export function CategoriesScreen() {
  const { t, text } = useLocale();
  const images = useImageOptions();
  const fields: FieldSpec[] = [
    { name: 'name', kind: 'localized', label: 'admin.common.name', rule: { required: true, maxLength: 120 } },
    { name: 'description', kind: 'localizedArea', label: 'admin.catalog.description', rule: { required: true } },
    { name: 'slug', kind: 'text', label: 'admin.catalog.slug', hint: 'admin.catalog.slugHint', rule: { maxLength: 120 } },
    { name: 'imageId', kind: 'select', label: 'admin.catalog.image', options: images },
    { name: 'sortOrder', kind: 'number', label: 'admin.catalog.sortOrder', rule: { min: 0 }, initial: '0' },
    { name: 'isActive', kind: 'checkbox', label: 'admin.common.active', initial: true },
  ];
  const columns: Column<S['AdminCategory']>[] = [
    { key: 'image', header: 'admin.catalog.image', render: (row) => <Thumb media={row.image} /> },
    { key: 'name', header: 'admin.common.name', sort: 'name', render: (row) => text(row.name) },
    { key: 'slug', header: 'admin.catalog.slug', render: (row) => <bdi>{row.slug}</bdi> },
    { key: 'sortOrder', header: 'admin.catalog.sortOrder', sort: 'sortOrder', render: (row) => row.sortOrder },
    { key: 'isActive', header: 'admin.common.status', render: (row) => <ActiveBadge active={row.isActive} /> },
  ];
  const config: CrudConfig<S['AdminCategory']> = {
    title: 'admin.nav.categories',
    path: '/categories',
    columns,
    fields,
    sort: 'sortOrder',
    searchable: true,
    filters: [ACTIVE_FILTER(t)],
    createLabel: 'admin.catalog.newCategory',
    editLabel: 'admin.catalog.editCategory',
  };
  return <CrudScreen config={config} />;
}

export function BannersScreen() {
  const { t, text } = useLocale();
  const images = useImageOptions();
  const fields: FieldSpec[] = [
    { name: 'title', kind: 'localized', label: 'admin.content.bannerTitle', rule: { required: true, maxLength: 120 } },
    { name: 'subtitle', kind: 'localized', label: 'admin.content.subtitle', rule: { maxLength: 200 } },
    { name: 'imageId', kind: 'select', label: 'admin.catalog.image', options: images, rule: { required: true } },
    { name: 'ctaLabel', kind: 'localized', label: 'admin.content.ctaLabel', rule: { maxLength: 60 } },
    { name: 'ctaLink', kind: 'text', label: 'admin.content.ctaLink', hint: 'admin.content.ctaLinkHint' },
    { name: 'sortOrder', kind: 'number', label: 'admin.catalog.sortOrder', rule: { min: 0 }, initial: '0' },
    { name: 'isActive', kind: 'checkbox', label: 'admin.common.active', initial: true },
  ];
  const config: CrudConfig<S['AdminBanner']> = {
    title: 'admin.nav.banners',
    path: '/banners',
    columns: [
      { key: 'image', header: 'admin.catalog.image', render: (row) => <Thumb media={row.image} /> },
      { key: 'title', header: 'admin.content.bannerTitle', render: (row) => text(row.title) },
      { key: 'sortOrder', header: 'admin.catalog.sortOrder', sort: 'sortOrder', render: (row) => row.sortOrder },
      { key: 'isActive', header: 'admin.common.status', render: (row) => <ActiveBadge active={row.isActive} /> },
    ],
    fields,
    sort: 'sortOrder',
    filters: [ACTIVE_FILTER(t)],
    createLabel: 'admin.content.newBanner',
    editLabel: 'admin.content.editBanner',
  };
  return <CrudScreen config={config} />;
}

export function LocationsScreen() {
  const { t, text, money } = useLocale();
  const cities = useOptions<S['AdminCity']>('/locations/cities', (city, pick) => ({ value: city.id, label: pick(city.name) }));
  const cityName = (id: string) => cities.find((city) => city.value === id)?.label ?? id;
  const cityConfig: CrudConfig<S['AdminCity']> = {
    title: 'admin.locations.cities',
    path: '/locations/cities',
    columns: [
      { key: 'name', header: 'admin.common.name', sort: 'name', render: (row) => text(row.name) },
      { key: 'sortOrder', header: 'admin.catalog.sortOrder', sort: 'sortOrder', render: (row) => row.sortOrder },
      { key: 'isActive', header: 'admin.common.status', render: (row) => <ActiveBadge active={row.isActive} /> },
    ],
    fields: [
      { name: 'name', kind: 'localized', label: 'admin.common.name', rule: { required: true, maxLength: 80 } },
      { name: 'sortOrder', kind: 'number', label: 'admin.catalog.sortOrder', rule: { min: 0 }, initial: '0' },
      { name: 'isActive', kind: 'checkbox', label: 'admin.common.active', initial: true },
    ],
    sort: 'sortOrder',
    createLabel: 'admin.locations.newCity',
    editLabel: 'admin.locations.editCity',
  };
  const areaConfig: CrudConfig<S['AdminArea']> = {
    title: 'admin.locations.areas',
    path: '/locations/areas',
    columns: [
      { key: 'name', header: 'admin.common.name', sort: 'name', render: (row) => text(row.name) },
      { key: 'city', header: 'admin.locations.city', render: (row) => cityName(row.cityId) },
      { key: 'fee', header: 'admin.locations.fee', sort: 'deliveryFee', render: (row) => <span className="num">{money(row.deliveryFee)}</span> },
      { key: 'isActive', header: 'admin.common.status', render: (row) => <ActiveBadge active={row.isActive} /> },
    ],
    fields: [
      { name: 'name', kind: 'localized', label: 'admin.common.name', rule: { required: true, maxLength: 80 } },
      { name: 'cityId', kind: 'select', label: 'admin.locations.city', options: cities, rule: { required: true }, createOnly: true },
      { name: 'deliveryFee', kind: 'money', label: 'admin.locations.fee', rule: { required: true, min: 0 } },
      { name: 'isActive', kind: 'checkbox', label: 'admin.common.active', initial: true },
    ],
    filters: [{ name: 'cityId', label: 'admin.locations.city', options: cities }],
    createLabel: 'admin.locations.newArea',
    editLabel: 'admin.locations.editArea',
  };
  return (
    <div className="stack">
      <PageHeader title={t('admin.nav.locations')} />
      <section>
        <CrudScreen config={cityConfig} level={2} />
      </section>
      <section>
        <CrudScreen config={areaConfig} level={2} />
      </section>
    </div>
  );
}

/** Edit-only partner screens share the list; the detail link goes to the page with balances and products. */
export function SuppliersScreen() {
  const { t, href } = useLocale();
  const config: CrudConfig<S['AdminSupplier']> = {
    title: 'admin.nav.suppliers',
    path: '/suppliers',
    columns: [
      { key: 'name', header: 'admin.common.name', sort: 'name', render: (row) => <Link href={href(`/suppliers/${row.id}`)}>{row.name}</Link> },
      { key: 'contact', header: 'admin.partners.contact', render: (row) => row.contactPerson ?? '' },
      { key: 'phone', header: 'admin.common.phone', render: (row) => (row.phone ? <bdi>{row.phone}</bdi> : '') },
      { key: 'isActive', header: 'admin.common.status', render: (row) => <ActiveBadge active={row.isActive} /> },
    ],
    fields: [
      { name: 'name', kind: 'text', label: 'admin.common.name', rule: { required: true, maxLength: 120 } },
      { name: 'company', kind: 'text', label: 'admin.partners.company' },
      { name: 'contactPerson', kind: 'text', label: 'admin.partners.contact' },
      { name: 'phone', kind: 'tel', label: 'admin.common.phone' },
      { name: 'whatsapp', kind: 'tel', label: 'admin.partners.whatsapp' },
      { name: 'email', kind: 'email', label: 'admin.common.email' },
      { name: 'address', kind: 'text', label: 'admin.partners.address' },
      { name: 'notes', kind: 'textarea', label: 'admin.partners.notes' },
      { name: 'isActive', kind: 'checkbox', label: 'admin.common.active', initial: true },
    ],
    sort: 'name',
    searchable: true,
    filters: [ACTIVE_FILTER(t)],
    createLabel: 'admin.partners.newSupplier',
    editLabel: 'admin.partners.editSupplier',
  };
  return <CrudScreen config={config} />;
}

export function DeliveryCompaniesScreen() {
  const { t, href } = useLocale();
  const config: CrudConfig<S['AdminDeliveryCompany']> = {
    title: 'admin.nav.delivery',
    path: '/delivery-companies',
    columns: [
      { key: 'name', header: 'admin.common.name', sort: 'name', render: (row) => <Link href={href(`/delivery-companies/${row.id}`)}>{row.name}</Link> },
      { key: 'contact', header: 'admin.partners.contact', render: (row) => row.contactPerson ?? '' },
      { key: 'phone', header: 'admin.common.phone', render: (row) => (row.phone ? <bdi>{row.phone}</bdi> : '') },
      { key: 'zones', header: 'admin.partners.zones', render: (row) => row.zoneCosts.length },
      { key: 'isActive', header: 'admin.common.status', render: (row) => <ActiveBadge active={row.isActive} /> },
    ],
    fields: [
      { name: 'name', kind: 'text', label: 'admin.common.name', rule: { required: true, maxLength: 120 } },
      { name: 'contactPerson', kind: 'text', label: 'admin.partners.contact' },
      { name: 'phone', kind: 'tel', label: 'admin.common.phone' },
      { name: 'email', kind: 'email', label: 'admin.common.email' },
      { name: 'notes', kind: 'textarea', label: 'admin.partners.notes' },
      { name: 'isActive', kind: 'checkbox', label: 'admin.common.active', initial: true },
    ],
    sort: 'name',
    searchable: true,
    filters: [ACTIVE_FILTER(t)],
    createLabel: 'admin.partners.newCompany',
    editLabel: 'admin.partners.editCompany',
  };
  return <CrudScreen config={config} />;
}
