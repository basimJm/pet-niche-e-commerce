'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { AdminComponents } from '@niche/api-client';
import { ApiError } from '@niche/core';
import { Button } from '@niche/ui';
import type { FieldSpec, Values } from '../../domain/form';
import { buildDiscount, discountValues, moveId, withKeywords, withoutDiscountFields } from '../../domain/product';
import { useGateway, useLocale, useToast } from '../context';
import { FormDialog, FormFields, useForm } from '../kit/Form';
import { useOptions } from '../kit/options';
import { AsyncView, Badge, PageHeader } from '../kit/states';
import { useAsync } from '../kit/useAsync';
import { PRODUCT_STATUSES, ProductStatusBadge, type ProductStatus } from './ProductsScreen';

type S = AdminComponents['schemas'];
type Product = S['AdminProduct'];
type Variant = Product['variants'][number];

interface VariantRow {
  id: string;
  sku: string | null;
  size: string | null;
  color: Variant['color'];
  quantity: number;
}

const VARIANT_FIELDS: FieldSpec[] = [
  { name: 'sku', kind: 'text', label: 'admin.products.sku', rule: { maxLength: 64 } },
  { name: 'size', kind: 'text', label: 'admin.products.size', rule: { maxLength: 32 } },
  { name: 'color.name', kind: 'localized', label: 'admin.products.colorName', rule: { maxLength: 40 } },
  { name: 'color.hex', kind: 'text', label: 'admin.products.colorHex', hint: 'admin.products.colorHexHint', rule: { maxLength: 7 } },
  { name: 'quantity', kind: 'number', label: 'admin.products.quantity', rule: { required: true, min: 0 }, initial: '0' },
];

/** A color needs a name; without one the whole color is dropped (null on update so it is removed). */
function cleanVariant(body: Values, mode: 'create' | 'update'): Values {
  const color = body.color as Values | undefined;
  const rest = { ...body };
  delete rest.color;
  if (color?.name) return { ...rest, color: color.hex ? color : { name: color.name } };
  return mode === 'update' ? { ...rest, color: null } : rest;
}

function VariantsEditor({ variants, onSave, onRemove }: { variants: VariantRow[]; onSave: (id: string | null, body: Values) => Promise<void>; onRemove: (id: string) => Promise<void> }) {
  const { t, text } = useLocale();
  const [dialog, setDialog] = useState<{ kind: 'edit'; row: VariantRow | null } | { kind: 'remove'; row: VariantRow } | null>(null);
  return (
    <section className="panel" aria-labelledby="variants-title">
      <header className="panel__head">
        <h2 id="variants-title">{t('admin.products.variants')}</h2>
        <Button onClick={() => setDialog({ kind: 'edit', row: null })}>{t('admin.products.addVariant')}</Button>
      </header>
      {variants.length === 0 ? <p className="muted">{t('admin.products.noVariants')}</p> : null}
      <ul className="plain-list">
        {variants.map((variant) => {
          const label = [variant.sku, variant.size, variant.color ? text(variant.color.name) : null].filter(Boolean).join(' · ') || variant.id;
          return (
            <li key={variant.id} className="row-line">
              <span>
                <bdi>{label}</bdi> <Badge>{t('admin.products.quantityValue', { count: String(variant.quantity) })}</Badge>
              </span>
              <span>
                <Button onClick={() => setDialog({ kind: 'edit', row: variant })} aria-label={`${t('admin.common.edit')} ${label}`}>
                  {t('admin.common.edit')}
                </Button>
                <Button onClick={() => setDialog({ kind: 'remove', row: variant })} aria-label={`${t('admin.common.remove')} ${label}`}>
                  {t('admin.common.remove')}
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
      {dialog?.kind === 'edit' ? (
        <FormDialog
          title={t(dialog.row ? 'admin.products.editVariant' : 'admin.products.addVariant')}
          fields={VARIANT_FIELDS}
          row={dialog.row as unknown as Values | null}
          mode={dialog.row ? 'update' : 'create'}
          onSubmit={(body) => onSave(dialog.row?.id ?? null, cleanVariant(body, dialog.row ? 'update' : 'create'))}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'remove' ? <FormDialog title={t('admin.common.remove')} fields={[]} message={t('admin.common.confirmDelete')} danger onSubmit={() => onRemove(dialog.row.id)} onClose={() => setDialog(null)} /> : null}
    </section>
  );
}

function Gallery({ ids, options, onChange }: { ids: string[]; options: { value: string; label: string }[]; onChange: (ids: string[]) => void }) {
  const { t } = useLocale();
  const [choice, setChoice] = useState('');
  const free = options.filter((option) => !ids.includes(option.value));
  return (
    <section className="panel" aria-labelledby="gallery-title">
      <h2 id="gallery-title">{t('admin.products.gallery')}</h2>
      <p className="field__hint">{t('admin.products.galleryHint')}</p>
      {ids.length === 0 ? <p className="muted">{t('admin.products.galleryEmpty')}</p> : null}
      <ol className="plain-list">
        {ids.map((id, index) => (
          <li key={id} className="row-line">
            <bdi>{id}</bdi>
            <span>
              <Button disabled={index === 0} onClick={() => onChange(moveId(ids, id, -1))} aria-label={`${t('admin.products.moveUp')} ${id}`}>
                ↑
              </Button>
              <Button disabled={index === ids.length - 1} onClick={() => onChange(moveId(ids, id, 1))} aria-label={`${t('admin.products.moveDown')} ${id}`}>
                ↓
              </Button>
              <Button onClick={() => onChange(ids.filter((other) => other !== id))} aria-label={`${t('admin.common.remove')} ${id}`}>
                {t('admin.common.remove')}
              </Button>
            </span>
          </li>
        ))}
      </ol>
      <div className="field">
        <label htmlFor="gallery-add">{t('admin.products.galleryAdd')}</label>
        <select id="gallery-add" value={choice} onChange={(event) => setChoice(event.target.value)}>
          <option value="">{t('admin.common.none')}</option>
          {free.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Button
          disabled={!choice}
          onClick={() => {
            onChange([...ids, choice]);
            setChoice('');
          }}
        >
          {t('admin.common.add')}
        </Button>
      </div>
    </section>
  );
}

function ProductEditor({ product, reload }: { product: Product | null; reload: () => void }) {
  const { t, text, href } = useLocale();
  const gateway = useGateway();
  const toast = useToast();
  const router = useRouter();
  const categories = useOptions<S['AdminCategory']>('/categories', (category, localized) => ({ value: category.id, label: localized(category.name) }));
  const suppliers = useOptions<S['AdminSupplier']>('/suppliers', (supplier) => ({ value: supplier.id, label: supplier.name }));
  const images = useOptions<S['AdminMedia']>('/media', (media) => ({ value: media.id, label: media.id }), { kind: 'image' });
  const videos = useOptions<S['AdminMedia']>('/media', (media) => ({ value: media.id, label: media.id }), { kind: 'video' });
  const [galleryIds, setGalleryIds] = useState<string[]>(product?.mediaIds ?? []);
  const [local, setLocal] = useState<VariantRow[]>([]);
  const [dialog, setDialog] = useState<{ kind: 'status'; status: ProductStatus } | { kind: 'delete' } | null>(null);
  const mode = product ? 'update' : 'create';

  const fields: FieldSpec[] = [
    { name: 'name', kind: 'localized', label: 'admin.common.name', rule: { required: true, maxLength: 160 } },
    { name: 'description', kind: 'markdown', label: 'admin.catalog.description', rule: { required: true } },
    { name: 'slug', kind: 'text', label: 'admin.catalog.slug', hint: 'admin.catalog.slugHint', rule: { maxLength: 160 } },
    { name: 'categoryId', kind: 'select', label: 'admin.products.category', options: categories, rule: { required: true } },
    { name: 'supplierId', kind: 'select', label: 'admin.products.supplier', options: suppliers, hint: 'admin.products.supplierHint' },
    { name: 'price', kind: 'money', label: 'admin.products.price', rule: { required: true, min: 0 } },
    { name: 'supplierCost', kind: 'money', label: 'admin.products.supplierCost', hint: 'admin.products.costHint', rule: { required: true, min: 0 } },
    { name: 'discountType', kind: 'select', label: 'admin.products.discountType', options: [{ value: 'percentage', label: t('admin.products.percentage') }, { value: 'fixed', label: t('admin.products.fixed') }] },
    { name: 'discountValue', kind: 'text', label: 'admin.products.discountValue', hint: 'admin.products.discountHint' },
    { name: 'discountStartsAt', kind: 'datetime', label: 'admin.products.discountStarts' },
    { name: 'discountEndsAt', kind: 'datetime', label: 'admin.products.discountEnds' },
    { name: 'isRecommended', kind: 'checkbox', label: 'admin.products.recommended' },
    { name: 'seo.title', kind: 'localized', label: 'admin.products.seoTitle', rule: { required: true, maxLength: 70 } },
    { name: 'seo.description', kind: 'localizedArea', label: 'admin.products.seoDescription', rule: { required: true, maxLength: 160 } },
    { name: 'seo.keywords.ar', kind: 'tags', label: 'admin.products.keywordsAr', hint: 'admin.common.tagsHint' },
    { name: 'seo.keywords.en', kind: 'tags', label: 'admin.products.keywordsEn', hint: 'admin.common.tagsHint' },
    ...(mode === 'create' ? ([{ name: 'status', kind: 'select', label: 'admin.common.status', options: PRODUCT_STATUSES.map((value) => ({ value, label: t(`admin.products.status.${value}`) })), initial: 'draft', rule: { required: true } }] as FieldSpec[]) : []),
  ];
  const row = product ? ({ ...product, ...discountValues(product.discount, 3) } as unknown as Values) : null;
  const form = useForm(fields, row);
  const [videoId, setVideoId] = useState(product?.video?.id ?? '');
  // Discount, gallery and video are edited outside the plain field list and merged into the request here.
  const save = async (body: Values) => {
    const discount = buildDiscount(form.values);
    if (!discount.ok) throw new ApiError('VALIDATION_FAILED', t('admin.common.min'), 422, [{ field: discount.field, rule: 'invalid', message: t('admin.products.discountInvalid') }]);
    if (!product && local.length === 0) throw new ApiError('VALIDATION_FAILED', t('admin.products.needVariant'), 422);
    const common = withKeywords(withoutDiscountFields(body));
    if (common.slug === null) delete common.slug;
    if (!product) {
      const created = await gateway.send<Product>('POST', '/products', { ...common, ...(discount.discount ? { discount: discount.discount } : {}), mediaIds: galleryIds, ...(videoId ? { videoId } : {}), variants: local.map(({ sku, size, color, quantity }) => cleanVariant({ ...(sku ? { sku } : {}), ...(size ? { size } : {}), ...(color ? { color } : {}), quantity }, 'create')) });
      toast.success(t('admin.products.created'));
      router.push(href(`/products/${created.id}`));
      return;
    }
    await gateway.send('PATCH', `/products/${product.id}`, { ...common, discount: discount.discount, mediaIds: galleryIds, videoId: videoId || null });
    toast.success(t('admin.common.saved'));
    reload();
  };

  const saveVariant = async (id: string | null, body: Values) => {
    if (product) {
      await (id ? gateway.send('PATCH', `/products/${product.id}/variants/${id}`, body) : gateway.send('POST', `/products/${product.id}/variants`, body));
      toast.success(t('admin.common.saved'));
      reload();
      return;
    }
    const entry = { id: id ?? `local-${local.length + 1}-${Date.now()}`, sku: (body.sku as string | undefined) ?? null, size: (body.size as string | undefined) ?? null, color: (body.color as Variant['color'] | undefined) ?? null, quantity: Number(body.quantity) };
    setLocal((current) => (id ? current.map((variant) => (variant.id === id ? entry : variant)) : [...current, entry]));
  };
  const removeVariant = async (id: string) => {
    if (product) {
      await gateway.send('DELETE', `/products/${product.id}/variants/${id}`);
      toast.success(t('admin.common.deleted'));
      reload();
      return;
    }
    setLocal((current) => current.filter((variant) => variant.id !== id));
  };

  const title = product ? text(product.name) : t('admin.products.newProduct');
  return (
    <>
      <PageHeader title={title} back={{ href: href('/products'), label: t('admin.nav.products') }} actions={product ? <ProductStatusBadge status={product.status} /> : null} />
      <form
        className="form-page"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.submit(mode, save);
        }}
      >
        <section className="panel field-grid" aria-label={t('admin.products.details')}>
          <FormFields fields={fields} form={form} mode={mode} />
        </section>
        <section className="panel" aria-labelledby="video-title">
          <h2 id="video-title">{t('admin.products.video')}</h2>
          <div className="field">
            <label htmlFor="product-video">{t('admin.products.video')}</label>
            <select id="product-video" value={videoId} onChange={(event) => setVideoId(event.target.value)}>
              <option value="">{t('admin.common.none')}</option>
              {videos.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </section>
        <Gallery ids={galleryIds} options={images} onChange={setGalleryIds} />
        {form.formError ? (
          <p className="field__error" role="alert">
            {form.formError}
          </p>
        ) : null}
        <div className="form-actions">
          <Button type="submit" variant="primary" disabled={form.busy}>
            {form.busy ? t('admin.common.saving') : t(product ? 'admin.common.save' : 'admin.common.create')}
          </Button>
        </div>
      </form>
      <VariantsEditor
        variants={product ? product.variants.map((variant) => ({ id: variant.id, sku: variant.sku, size: variant.size, color: variant.color, quantity: variant.quantity })) : local}
        onSave={saveVariant}
        onRemove={removeVariant}
      />
      {product ? (
        <section className="panel" aria-labelledby="status-title">
          <h2 id="status-title">{t('admin.products.statusActions')}</h2>
          <p className="field__hint">{t('admin.products.statusHint')}</p>
          <div className="actions">
            {PRODUCT_STATUSES.filter((status) => status !== product.status).map((status) => (
              <Button key={status} onClick={() => setDialog({ kind: 'status', status })}>
                {t('admin.products.moveTo', { status: t(`admin.products.status.${status}`) })}
              </Button>
            ))}
            {product.status === 'draft' ? (
              <Button variant="danger" onClick={() => setDialog({ kind: 'delete' })}>
                {t('admin.common.delete')}
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}
      {product && dialog?.kind === 'status' ? (
        <FormDialog
          title={t('admin.products.moveTo', { status: t(`admin.products.status.${dialog.status}`) })}
          fields={[]}
          message={t('admin.products.statusConfirm')}
          onSubmit={async () => {
            await gateway.send('PATCH', `/products/${product.id}/status`, { status: dialog.status });
            toast.success(t('admin.common.saved'));
            reload();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {product && dialog?.kind === 'delete' ? (
        <FormDialog
          title={t('admin.common.delete')}
          fields={[]}
          message={t('admin.common.confirmDelete')}
          danger
          onSubmit={async () => {
            await gateway.send('DELETE', `/products/${product.id}`);
            toast.success(t('admin.common.deleted'));
            router.push(href('/products'));
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}

/** Create (no id) or edit one product on a full page; the form is keyed by update time so a reload shows saved values. */
export function ProductFormScreen({ id }: { id?: string }) {
  const gateway = useGateway();
  const state = useAsync(() => (id ? gateway.get<Product>(`/products/${id}`) : Promise.resolve(null)), [id]);
  return <AsyncView state={state}>{(product) => <ProductEditor key={product?.updatedAt ?? 'new'} product={product} reload={state.reload} />}</AsyncView>;
}
