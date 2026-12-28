import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../../testing/render';
import { adminGateway } from '../../infrastructure/api';
import { useAuth, useGateway, useLocale } from '../context';
import { LocationsScreen } from '../screens/crud';
import { CrudScreen, type CrudConfig } from './CrudScreen';
import { FormDialog } from './Form';
import { Pagination } from './DataTable';
import type { FieldSpec } from '../../domain/form';

interface Row {
  id: string;
  slug: string;
}
const config = (extra: Partial<CrudConfig<Row>>): CrudConfig<Row> => ({
  title: 'admin.nav.categories',
  path: '/categories',
  columns: [{ key: 'slug', header: 'admin.common.name', render: (row) => row.slug }],
  fields: [],
  createLabel: 'admin.common.create',
  editLabel: 'admin.common.edit',
  ...extra,
});

describe('CrudScreen options', () => {
  it('hides create and delete when unsupported and renders row extras', async () => {
    await renderApp(<CrudScreen config={config({ canCreate: false, canDelete: false, rowExtra: (row) => <span>extra {row.id}</span> })} />);
    expect(await screen.findByText('extra category-1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('shows no empty-state action when creation is unsupported', async () => {
    await renderApp(<CrudScreen config={config({ canCreate: false })} />, { scenario: 'empty' });
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create' })).toBeNull();
  });
});

describe('providers', () => {
  it('explains a missing provider', () => {
    const Probe = () => {
      useGateway();
      return null;
    };
    expect(() => render(<Probe />)).toThrow('wrap the screen in AppProviders');
  });
});

describe('Pagination', () => {
  it('handles an empty result set', async () => {
    await renderApp(<Pagination meta={{ page: 1, limit: 10, total: 0, totalPages: 0 }} onPage={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });
});

describe('markdown field errors', () => {
  it('flags an empty required markdown field and keeps the editor accessible', async () => {
    const fields: FieldSpec[] = [{ name: 'content', kind: 'markdown', label: 'admin.common.name', rule: { required: true } }];
    await renderApp(<FormDialog title="Page" fields={fields} mode="update" row={{}} submitLabel="Save" onClose={() => undefined} onSubmit={async () => undefined} />);
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(within(dialog).getAllByRole('textbox')[0]).toHaveAttribute('aria-invalid', 'true'));
  });
});

describe('details', () => {
  it('goes back a page and types into the markdown editor', async () => {
    const pages: number[] = [];
    await renderApp(<Pagination meta={{ page: 2, limit: 10, total: 30, totalPages: 3 }} onPage={(page) => pages.push(page)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(pages).toEqual([1, 3]);
    const fields: FieldSpec[] = [{ name: 'content', kind: 'markdown', label: 'admin.common.name' }];
    await renderApp(<FormDialog title="Page" fields={fields} mode="update" row={{}} submitLabel="Save" onClose={() => undefined} onSubmit={async () => undefined} />);
    const [editor] = within(screen.getByRole('dialog')).getAllByRole('textbox');
    fireEvent.change(editor as HTMLElement, { target: { value: 'hello' } });
    expect(editor).toHaveValue('hello');
  });

  it('returns empty text for a missing localized value', async () => {
    const Probe = () => <span data-testid="out">[{useLocale().text(null)}]</span>;
    await renderApp(<Probe />);
    expect(screen.getByTestId('out')).toHaveTextContent('[]');
  });

  it('falls back to the id when the city list lacks a city', async () => {
    const gateway = { ...adminGateway, list: (async (path: string, query?: Parameters<typeof adminGateway.list>[1]) => (path === '/locations/cities' && query?.limit === 100 ? { items: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } } : adminGateway.list(path, query))) as typeof adminGateway.list };
    await renderApp(<LocationsScreen />, { gateway });
    expect(await screen.findAllByRole('cell', { name: /^city-/ })).not.toHaveLength(0);
  });

  it('opens the create dialog from the empty state', async () => {
    await renderApp(<CrudScreen config={config({})} />, { scenario: 'empty' });
    await screen.findByText('Nothing here yet');
    fireEvent.click(screen.getAllByRole('button', { name: 'Create' })[1] as HTMLElement);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('previews both language panes, tolerates a half-filled value and a select without options', async () => {
    const fields: FieldSpec[] = [
      { name: 'content', kind: 'markdown', label: 'admin.common.name' },
      { name: 'pick', kind: 'select', label: 'admin.common.status' },
    ];
    await renderApp(<FormDialog title="Page" fields={fields} mode="update" row={{ content: { ar: 'مرحبا' } }} submitLabel="Save" onClose={() => undefined} onSubmit={async () => undefined} />);
    const dialog = screen.getByRole('dialog');
    for (const toggle of within(dialog).getAllByRole('button', { name: 'Preview' })) fireEvent.click(toggle);
    expect(within(dialog).getByLabelText('Arabic Preview')).toHaveAttribute('dir', 'rtl');
    expect(within(dialog).getByLabelText('English Preview')).toHaveAttribute('dir', 'ltr');
  });

  it('signs out locally even when the server call fails', async () => {
    const auth = { login: async () => ({ id: 'a', email: 'e', name: 'n', role: 'owner' as const }), restore: async () => ({ id: 'a', email: 'e', name: 'n', role: 'owner' as const }), logout: async () => Promise.reject(new Error('offline')) };
    const Probe = () => {
      const { status, logout } = useAuth();
      return <button onClick={() => void logout()}>{status}</button>;
    };
    await renderApp(<Probe />, { auth });
    fireEvent.click(await screen.findByRole('button', { name: 'authenticated' }));
    expect(await screen.findByRole('button', { name: 'anonymous' })).toBeInTheDocument();
  });
});
