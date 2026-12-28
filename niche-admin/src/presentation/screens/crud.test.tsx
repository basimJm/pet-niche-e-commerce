import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../../testing/render';
import { BannersScreen, CategoriesScreen, DeliveryCompaniesScreen, LocationsScreen, SuppliersScreen, Thumb } from './crud';

const row = async (name: string) => (await screen.findByRole('cell', { name })).closest('tr') as HTMLElement;
const dialog = () => screen.getByRole('dialog');

describe('CategoriesScreen', () => {
  it('lists, creates, edits and deletes with toasts, and shows the server error for a category in use', async () => {
    await renderApp(<CategoriesScreen />);
    expect(await screen.findByText('Dogs')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'New category' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Create' }));
    expect(within(dialog()).getAllByText('This field is required').length).toBeGreaterThan(0);
    fireEvent.change(within(dialog()).getAllByLabelText('Arabic')[0] as HTMLElement, { target: { value: 'أسماك' } });
    fireEvent.change(within(dialog()).getAllByLabelText('English')[0] as HTMLElement, { target: { value: 'Fish' } });
    fireEvent.change(within(dialog()).getAllByLabelText('Arabic')[1] as HTMLElement, { target: { value: 'كل شيء' } });
    fireEvent.change(within(dialog()).getAllByLabelText('English')[1] as HTMLElement, { target: { value: 'All fish things' } });
    await waitFor(() => expect(within(dialog()).getByRole('option', { name: /media-1/ })).toBeInTheDocument());
    fireEvent.change(within(dialog()).getByLabelText('Image'), { target: { value: 'media-1' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(await screen.findByText('Fish')).toBeInTheDocument();

    fireEvent.click(within(await row('Fish')).getByRole('button', { name: 'Edit' }));
    expect(within(dialog()).getByLabelText('Slug')).toHaveValue('fish');
    fireEvent.change(within(dialog()).getAllByLabelText('English')[0] as HTMLElement, { target: { value: 'Fishes' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Fishes')).toBeInTheDocument();

    fireEvent.click(within(await row('Fishes')).getByRole('button', { name: 'Delete' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('Fishes')).toBeNull());

    fireEvent.click(within(await row('Dogs')).getByRole('button', { name: 'Delete' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog()).findByText('Products still use this category.')).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the server field error for a taken slug', async () => {
    await renderApp(<CategoriesScreen />);
    fireEvent.click(within(await row('Cats')).getByRole('button', { name: 'Edit' }));
    fireEvent.change(within(dialog()).getByLabelText('Slug'), { target: { value: 'dogs' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));
    expect(await within(dialog()).findByText('Slug already used.')).toBeInTheDocument();
  });

  it('renders in Arabic and filters by status', async () => {
    await renderApp(<CategoriesScreen />, { locale: 'ar' });
    expect(await screen.findByText('كلاب')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('الحالة'), { target: { value: 'false' } });
    expect(await screen.findByText('لا يوجد شيء هنا بعد')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'تصنيف جديد' }).length).toBeGreaterThan(0);
  });

  it('shows the empty state with a create button, and the error state', async () => {
    const empty = await renderApp(<CategoriesScreen />, { scenario: 'empty' });
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'New category' })).toHaveLength(2);
    empty.unmount();
    await renderApp(<CategoriesScreen />, { scenario: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('BannersScreen', () => {
  it('requires an image, then creates a banner', async () => {
    await renderApp(<BannersScreen />);
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: 'New banner' }));
    fireEvent.change(within(dialog()).getAllByLabelText('Arabic')[0] as HTMLElement, { target: { value: 'عرض' } });
    fireEvent.change(within(dialog()).getAllByLabelText('English')[0] as HTMLElement, { target: { value: 'Sale' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Create' }));
    expect(within(dialog()).getByText('This field is required')).toBeInTheDocument();
    await waitFor(() => expect(within(dialog()).getByRole('option', { name: /media-1/ })).toBeInTheDocument());
    fireEvent.change(within(dialog()).getByLabelText(/Image/), { target: { value: 'media-1' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Sale')).toBeInTheDocument();
  });
});

describe('LocationsScreen', () => {
  it('manages cities and areas with fees in money format', async () => {
    await renderApp(<LocationsScreen />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Locations' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: 'Cities' })).toBeInTheDocument();
    const areas = screen.getByRole('region', { name: 'Areas' });
    await within(areas).findByRole('table');
    expect(within(areas).getAllByText(/JOD|د\.أ|\d\.\d{3}/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'New area' }));
    await waitFor(() => expect(within(dialog()).getAllByRole('option').length).toBeGreaterThan(1));
    const options = within(dialog()).getByLabelText(/City/) as HTMLSelectElement;
    fireEvent.change(options, { target: { value: (options.options[1] as HTMLOptionElement).value } });
    fireEvent.change(within(dialog()).getAllByLabelText('Arabic')[0] as HTMLElement, { target: { value: 'منطقة' } });
    fireEvent.change(within(dialog()).getAllByLabelText('English')[0] as HTMLElement, { target: { value: 'Zone Z' } });
    fireEvent.change(within(dialog()).getByLabelText(/Delivery fee/), { target: { value: '2.5' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Create' }));
    expect(await within(areas).findByText('Zone Z')).toBeInTheDocument();
    fireEvent.change(within(areas).getByLabelText('City'), { target: { value: options.options[1]?.value } });
    expect(await within(areas).findByText('Zone Z')).toBeInTheDocument();
  });
});

describe('partner lists', () => {
  it('lists suppliers with a detail link and creates one', async () => {
    await renderApp(<SuppliersScreen />);
    const link = await screen.findByRole('link', { name: 'Green Paws' });
    expect(link.getAttribute('href')).toMatch(/^\/en\/suppliers\/supplier-/);
    fireEvent.click(screen.getByRole('button', { name: 'New supplier' }));
    fireEvent.change(within(dialog()).getByLabelText(/Name/), { target: { value: 'Brand New Supplier' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Create' }));
    expect(await screen.findByRole('link', { name: 'Brand New Supplier' })).toBeInTheDocument();
  });

  it('lists delivery companies with zones count', async () => {
    await renderApp(<DeliveryCompaniesScreen />);
    const link = await screen.findByRole('link', { name: 'FastGo Delivery' });
    expect(link.getAttribute('href')).toMatch(/^\/en\/delivery-companies\//);
    fireEvent.click(screen.getByRole('button', { name: 'New delivery company' }));
    fireEvent.change(within(dialog()).getByLabelText(/Name/), { target: { value: 'Zoom' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Create' }));
    expect(await screen.findByRole('link', { name: 'Zoom' })).toBeInTheDocument();
  });
});

describe('Thumb', () => {
  it('renders nothing without a picture', async () => {
    const { container } = await renderApp(<Thumb media={null} />);
    expect(container.querySelector('img')).toBeNull();
  });
});
