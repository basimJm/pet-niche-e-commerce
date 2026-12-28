import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApiError } from '@niche/core';
import { adminGateway } from '../../infrastructure/api';
import { renderApp } from '../../testing/render';
import { BroadcastsScreen, PageEditorScreen, PagesScreen, ReviewsScreen } from './ContentScreens';
import { SettingsScreen, SystemScreen } from './SystemScreens';

const dialog = () => screen.getByRole('dialog');
const confirm = () => fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('ReviewsScreen', () => {
  it('hides a review with a reason and shows it again', async () => {
    await renderApp(<ReviewsScreen />);
    expect(await screen.findByRole('button', { name: 'Hide Omar' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hide Omar' }));
    fireEvent.change(within(dialog()).getByLabelText('Reason'), { target: { value: 'Spam' } });
    confirm();
    await closed();
    expect(await screen.findByRole('button', { name: 'Show again Omar' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show again Omar' }));
    confirm();
    await closed();
    expect(await screen.findByRole('button', { name: 'Hide Omar' })).toBeInTheDocument();
  });

  it('filters hidden reviews and by rating, and shows empty and error states', async () => {
    const view = await renderApp(<ReviewsScreen />);
    await screen.findByRole('button', { name: 'Hide Omar' });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'true' } });
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2));
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Rating'), { target: { value: '5' } });
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(3));
    view.unmount();
    const empty = await renderApp(<ReviewsScreen />, { scenario: 'empty' });
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    empty.unmount();
    await renderApp(<ReviewsScreen />, { scenario: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('BroadcastsScreen', () => {
  it('validates, sends a broadcast and lists it', async () => {
    await renderApp(<BroadcastsScreen />);
    expect(await screen.findByText('Year-end offer')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Send broadcast' }));
    expect((await screen.findAllByText('This field is required')).length).toBeGreaterThan(0);
    const arabic = screen.getAllByLabelText('Arabic');
    const english = screen.getAllByLabelText('English');
    for (const [field, value] of [[arabic[0], 'عنوان'], [english[0], 'Hello'], [arabic[1], 'رسالة'], [english[1], 'World']] as const) {
      fireEvent.change(field as HTMLElement, { target: { value } });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Send broadcast' }));
    expect(await screen.findByText('Broadcast queued')).toBeInTheDocument();
    expect(await screen.findByText('Hello')).toBeInTheDocument();
  });
});

describe('Pages', () => {
  it('lists pages with their state', async () => {
    await renderApp(<PagesScreen />);
    expect(await screen.findByRole('link', { name: 'Edit Contact' })).toHaveAttribute('href', '/en/pages/contact');
    expect(screen.getAllByText('Draft').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Not created yet').length).toBeGreaterThan(0);
  });

  it('edits a page, previews markdown safely and saves', async () => {
    await renderApp(<PageEditorScreen slug="faq" />);
    const english = (await screen.findAllByLabelText('English'))[1] as HTMLElement;
    fireEvent.change(english, { target: { value: '# Hi\n\n<script>alert(1)</script>' } });
    expect(document.querySelector('script')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('shows server errors when publishing an incomplete page', async () => {
    await renderApp(<PageEditorScreen slug="terms" />);
    const published = await screen.findByLabelText('Published');
    fireEvent.click(published);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
  });

  it('offers a new empty page when it is not found and keeps other errors', async () => {
    const view = await renderApp(<PageEditorScreen slug="nope" />);
    await screen.findByLabelText('Published');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    view.unmount();
    const failing = { ...adminGateway, get: async () => Promise.reject(new ApiError('INTERNAL_ERROR', 'Boom', 500)) } as unknown as typeof adminGateway;
    const broken = await renderApp(<PageEditorScreen slug="faq" />, { gateway: failing });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    broken.unmount();
    const gateway = {
      ...adminGateway,
      get: async (path: string) => (path === '/pages/faq' ? { slug: 'faq', title: null, content: null, isPublished: false, exists: false, updatedAt: null } : adminGateway.get(path)),
      send: async (_method: string, _path: string, body: unknown) => body,
    } as unknown as typeof adminGateway;
    await renderApp(<PageEditorScreen slug="faq" />, { gateway });
    await screen.findByLabelText('Published');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });
});

describe('SettingsScreen', () => {
  it('edits a setting within its limits', async () => {
    await renderApp(<SettingsScreen />);
    const section = (await screen.findByText('search.popularWindowDays')).closest('section') as HTMLElement;
    expect(within(section).getByText(/Allowed 1 to 365, default 30/)).toBeInTheDocument();
    const input = within(section).getByRole('spinbutton');
    fireEvent.change(input, { target: { value: '999' } });
    fireEvent.click(within(section).getByRole('button', { name: 'Save' }));
    expect(await within(section).findByText(/at most|too large|365/i)).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '14' } });
    fireEvent.click(within(section).getByRole('button', { name: 'Save' }));
    expect((await screen.findAllByText('Saved')).length).toBeGreaterThan(0);
  });

  it('shows the error state', async () => {
    await renderApp(<SettingsScreen />, { scenario: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('SystemScreen', () => {
  it('shows the search status, reindexes and reconciles', async () => {
    await renderApp(<SystemScreen />);
    expect(await screen.findByText('Indexed documents')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reindex' }));
    confirm();
    expect((await screen.findAllByText('Reindex started')).length).toBeGreaterThan(0);
    await closed();
    fireEvent.click(screen.getByRole('button', { name: 'Reconcile' }));
    confirm();
    expect(await screen.findByText(/Last reconcile/)).toBeInTheDocument();
  });

  it('retries one failed event and then all of them', async () => {
    await renderApp(<SystemScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Retry product.updated' }));
    confirm();
    await closed();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Retry product.updated' })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Retry all' }));
    confirm();
    await closed();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Retry order.created' })).not.toBeInTheDocument());
  });

  it('shows a failed action and an engine that is down', async () => {
    const down = await adminGateway.get<Record<string, unknown>>('/search/status');
    const gateway = {
      ...adminGateway,
      get: async (path: string) => (path === '/search/status' ? { ...down, engine: 'down', indexedDocuments: null, inSync: false, sync: { ...(down.sync as object), status: 'degraded', lastReconcile: null } } : adminGateway.get(path)),
      send: async () => {
        throw new ApiError('SEARCH_UNAVAILABLE', 'Search is down', 503);
      },
    } as unknown as typeof adminGateway;
    await renderApp(<SystemScreen />, { gateway });
    expect(await screen.findByText('Down')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reindex' }));
    confirm();
    expect(await within(dialog()).findByRole('alert')).toBeInTheDocument();
  });

  it('names the product in the active language and falls back to its slug or id', async () => {
    const view = await renderApp(<ReviewsScreen />, { locale: 'ar' });
    expect((await screen.findAllByRole('link', { name: 'علف كلاب بالدجاج' })).length).toBeGreaterThan(0);
    view.unmount();
    const bare = (productSlug: string | null) => ({
      ...adminGateway,
      list: async (path: string, query?: Record<string, string>) => {
        const page = await adminGateway.list<Record<string, unknown>>(path, query);
        return { ...page, items: page.items.map((row) => ({ ...row, productName: null, productSlug })) };
      },
    }) as unknown as typeof adminGateway;
    const slugged = await renderApp(<ReviewsScreen />, { gateway: bare('dog-food') });
    expect((await screen.findAllByRole('link', { name: 'dog-food' })).length).toBeGreaterThan(0);
    slugged.unmount();
    await renderApp(<ReviewsScreen />, { gateway: bare(null) });
    expect((await screen.findAllByRole('link', { name: /^product-/ })).length).toBeGreaterThan(0);
  });
});
