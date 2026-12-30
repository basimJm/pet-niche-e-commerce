import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { adminGateway } from '../../infrastructure/api';
import { navigationMock } from '../../testing/navigation';
import { renderApp } from '../../testing/render';
import { ProductFormScreen } from './ProductFormScreen';
import { ProductsScreen } from './ProductsScreen';

const field = (label: string) => screen.getByText(label, { selector: '.field__label' }).closest('.field') as HTMLElement;
const pair = (label: string, ar: string, en: string) => {
  const boxes = within(field(label)).getAllByRole('textbox');
  fireEvent.change(boxes[0] as HTMLElement, { target: { value: ar } });
  fireEvent.change(boxes[1] as HTMLElement, { target: { value: en } });
};
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const dialog = () => screen.getByRole('dialog');
const confirm = async (name = 'Confirm') => fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name }));
const submit = () => fireEvent.click(screen.getByRole('button', { name: /^(Save|Create)$/ }));
const withVideo = {
  ...adminGateway,
  list: async (path: string, query?: Record<string, string | number>) =>
    query?.kind === 'video' ? { items: [{ id: 'video-1', kind: 'video', url: 'https://cdn.example.test/v.mp4', attached: false, createdAt: '2026-01-01T00:00:00.000Z' }], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } } : adminGateway.list(path, query),
} as unknown as typeof adminGateway;
const edit = async (id: string, locale: 'en' | 'ar' = 'en') => {
  const view = await renderApp(<ProductFormScreen id={id} />, { locale });
  await screen.findByRole('heading', { level: 2, name: locale === 'en' ? 'Variants' : 'الأنواع' });
  return view;
};

describe('ProductsScreen', () => {
  it('lists products, filters by status and links to the form', async () => {
    await renderApp(<ProductsScreen />);
    expect((await screen.findAllByRole('link', { name: /Edit/ }))[0]?.getAttribute('href')).toMatch(/^\/en\/products\/product-/);
    expect(screen.getByRole('link', { name: 'New product' }).getAttribute('href')).toBe('/en/products/new');
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'draft' } });
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2));
    expect(screen.getByText('Draft', { selector: '.ui-tag' })).toBeInTheDocument();
  });

  it('shows empty and error states', async () => {
    const view = await renderApp(<ProductsScreen />, { scenario: 'empty' });
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    view.unmount();
    await renderApp(<ProductsScreen />, { scenario: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('ProductFormScreen create', () => {
  const open = async () => {
    navigationMock.reset();
    await renderApp(<ProductFormScreen />, { gateway: withVideo });
    await screen.findByRole('heading', { level: 2, name: 'Variants' });
  };

  it('validates, needs a variant, then creates the product with its variant and opens it', async () => {
    await open();
    submit();
    expect((await screen.findAllByText('This field is required')).length).toBeGreaterThan(3);
    pair('Name', 'منتج جديد', 'Brand new');
    pair('Description', 'وصف', 'Description');
    pair('Search title', 'عنوان', 'Title');
    pair('Search description', 'وصف بحث', 'Search description');
    fireEvent.change(screen.getByLabelText(/^Category/), { target: { value: 'category-1' } });
    type('Price *', '12.5');
    type('Supplier cost *', '7');
    submit();
    expect(await screen.findByText('Add at least one variant before saving.')).toBeInTheDocument();

    await screen.findByRole('option', { name: 'media-1' });
    fireEvent.click(screen.getByRole('button', { name: 'Add variant' }));
    pair('Color name', 'أحمر', 'Red');
    type('Color code', '#AA0000');
    type('SKU', 'NEW-1');
    type('Size', 'L');
    type('Quantity *', '4');
    await confirm();
    expect(await screen.findByText(/NEW-1 · L · Red/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add variant' }));
    type('Quantity *', '1');
    await confirm();
    await screen.findByText('1 in stock');
    fireEvent.click(screen.getByRole('button', { name: 'Edit NEW-1 · L · Red' }));
    type('Quantity *', '6');
    await confirm();
    expect(await screen.findByText('6 in stock')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Remove product-|^Remove local-/ }));
    await confirm();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.change(screen.getByLabelText('Add an image'), { target: { value: 'media-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Video' }), { target: { value: 'video-1' } });
    fireEvent.change(screen.getByLabelText('Discount type'), { target: { value: 'percentage' } });
    type('Discount value', '10');
    submit();
    expect(await screen.findByText('Product created')).toBeInTheDocument();
    await waitFor(() => expect(navigationMock.router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/en\/products\/product-/)));
  });

  it('shows server errors on the form (taken slug)', async () => {
    await open();
    pair('Name', 'س', 'S');
    pair('Description', 'و', 'D');
    pair('Search title', 'ع', 'T');
    pair('Search description', 'ع', 'T');
    fireEvent.change(screen.getByLabelText(/^Category/), { target: { value: 'category-1' } });
    type('Price *', '1');
    type('Supplier cost *', '1');
    type('Slug', 'dog-food');
    fireEvent.click(screen.getByRole('button', { name: 'Add variant' }));
    type('Quantity *', '1');
    await confirm();
    await screen.findByText('1 in stock');
    submit();
    expect(await screen.findByText('Slug already used.')).toBeInTheDocument();
    expect(navigationMock.router.push).not.toHaveBeenCalled();
  });
});

describe('ProductFormScreen edit', () => {
  it('saves changes, rejects a bad discount and clears a discount', async () => {
    await edit('product-1');
    type('Price *', '20');
    type('Slug', '');
    type('Discount value', '150');
    submit();
    expect(await screen.findByText('Enter a valid value for the chosen discount type.')).toBeInTheDocument();
    type('Discount value', '20');
    submit();
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Discount type'), { target: { value: '' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Video' }), { target: { value: '' } });
    submit();
    await waitFor(() => expect(screen.getAllByText('Saved').length).toBeGreaterThan(0));
  });

  it('orders and removes gallery images', async () => {
    await edit('product-1');
    await screen.findByRole('option', { name: 'media-2' });
    fireEvent.change(screen.getByLabelText('Add an image'), { target: { value: 'media-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move earlier media-2' }));
    expect(screen.getByRole('button', { name: 'Move earlier media-2' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move later media-1' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Move later media-2' }));
    expect(screen.getByRole('button', { name: 'Move later media-2' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Move earlier media-2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove media-2' }));
    expect(screen.queryByRole('button', { name: 'Remove media-2' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove media-1' }));
    expect(screen.getByText('No images yet.')).toBeInTheDocument();
  });

  it('adds, edits and removes variants through their own endpoints', async () => {
    await edit('product-2');
    fireEvent.click(screen.getByRole('button', { name: 'Add variant' }));
    type('SKU', 'EXTRA');
    pair('Color name', 'أزرق', 'Blue');
    type('Quantity *', '3');
    await confirm();
    expect(await screen.findByText(/EXTRA · Blue/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit EXTRA · Blue' }));
    type('Quantity *', '9');
    await confirm();
    expect(await screen.findByText('9 in stock')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove EXTRA · Blue' }));
    await confirm();
    await waitFor(() => expect(screen.queryByText(/EXTRA/)).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: /^Edit SKU-2/ }));
    type('Quantity *', '2');
    await confirm();
    expect(await screen.findByText('2 in stock')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Remove SKU-2/ }));
    await confirm();
    expect(await within(dialog()).findByRole('alert')).toBeInTheDocument();
  });

  it('clears the color of a variant that has none', async () => {
    await edit('product-1');
    fireEvent.click(screen.getByRole('button', { name: /^Edit SKU-1/ }));
    type('Quantity *', '4');
    await confirm();
    expect(await screen.findByText('4 in stock')).toBeInTheDocument();
  });

  it('changes status, explains an incomplete product and deletes only drafts', async () => {
    await edit('product-1');
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Move to: Archived' }));
    await confirm();
    await waitFor(() => expect(screen.getByText('Archived', { selector: '.ui-tag' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Move to: Draft' }));
    await confirm();
    await waitFor(() => expect(screen.getByText('Draft', { selector: '.ui-tag' })).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/^Supplier$/), { target: { value: '' } });
    submit();
    await waitFor(() => expect(screen.getAllByText('Saved')).toHaveLength(3));
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Move to: Active' }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    await confirm();
    expect(await within(dialog()).findByRole('alert')).toBeInTheDocument();
    await confirm('Cancel');
    navigationMock.reset();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await confirm();
    await waitFor(() => expect(navigationMock.router.push).toHaveBeenCalledWith('/en/products'));
  });

  it('shows Arabic labels and the not-found error', async () => {
    const view = await edit('product-1', 'ar');
    expect(screen.getByRole('button', { name: 'إضافة نوع' })).toBeInTheDocument();
    view.unmount();
    await renderApp(<ProductFormScreen id="missing" />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
