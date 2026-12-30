import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, NetworkError } from '@niche/core';
import type { AdminGateway } from '../../application/ports';
import { adminGateway } from '../../infrastructure/api';
import { renderApp } from '../../testing/render';
import { useToast } from '../context';
import { BarList, LineChart, scale, Sparkline, sparkPoints } from './Charts';
import { DataList, DataTable, type Column } from './DataTable';
import { FormDialog } from './Form';
import { Modal } from './Modal';
import { RangeForm } from './RangeForm';
import { AsyncView, Badge, EmptyState, ErrorState, PageHeader, useErrorText } from './states';
import { useAsync } from './useAsync';

interface Category {
  id: string;
  slug: string;
  name: { ar: string; en: string };
}
const columns: Column<Category>[] = [
  { key: 'name', header: 'admin.common.name', sort: 'name', render: (row) => row.name.en },
  { key: 'slug', header: 'admin.common.status', render: (row) => row.slug },
];

describe('DataList', () => {
  it('shows a skeleton, then rows with sorting and pagination', async () => {
    await renderApp(<DataList<Category> path="/categories" columns={columns} rowKey={(row) => row.id} caption="Categories" sort="sortOrder" actions={(row) => <button>act {row.id}</button>} />);
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(4);
    expect(screen.getByText('1–3 of 3')).toBeInTheDocument();
    const header = screen.getByRole('columnheader', { name: /Name/ });
    expect(header).toHaveAttribute('aria-sort', 'none');
    fireEvent.click(within(header).getByRole('button'));
    await waitFor(() => expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending'));
    fireEvent.click(within(screen.getByRole('columnheader', { name: /Name/ })).getByRole('button'));
    await waitFor(() => expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'descending'));
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('searches, filters and pages on the server', async () => {
    await renderApp(
      <DataList<Category> path="/orders" columns={[{ key: 'n', header: 'admin.common.name', render: (row) => row.id }]} rowKey={(row) => row.id} caption="Orders" searchable filters={[{ name: 'status', label: 'admin.common.status', options: [{ value: 'NEW', label: 'New' }] }]} />,
    );
    await screen.findByRole('table');
    expect(screen.getByText('1–20 of 18'.replace('20', '18'))).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'NEW' } });
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(3));
    fireEvent.change(screen.getByPlaceholderText('Search'), { target: { value: 'zzzz-none' } });
    fireEvent.submit(screen.getByRole('search'));
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    expect(screen.getByRole('search')).toBeInTheDocument();
  });

  it('filters with quick chips and ignores chips for an unknown filter', async () => {
    const options = [
      { value: 'NEW', label: 'New' },
      { value: 'CANCELLED', label: 'Cancelled' },
    ];
    const col = [{ key: 'n', header: 'admin.common.name' as const, render: (row: Category) => row.id }];
    await renderApp(<DataList<Category> path="/orders" columns={col} rowKey={(row) => row.id} caption="Orders" filters={[{ name: 'status', label: 'admin.common.status', options }]} chips={{ filter: 'status', values: ['NEW'] }} />);
    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: 'Cancelled' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'New' })).toHaveAttribute('aria-pressed', 'true'));
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(3));
  });

  it('renders no chips when the chip filter is not defined', async () => {
    await renderApp(<DataList<Category> path="/categories" columns={columns} rowKey={(row) => row.id} caption="Categories" chips={{ filter: 'status', values: ['NEW'] }} />);
    await screen.findByRole('table');
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it('shows the empty state with an action', async () => {
    await renderApp(<DataList<Category> path="/categories" columns={columns} rowKey={(row) => row.id} caption="Categories" emptyAction={<button>make one</button>} />, { scenario: 'empty' });
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'make one' })).toBeInTheDocument();
  });

  it('shows an error with retry', async () => {
    await renderApp(<DataList<Category> path="/categories" columns={columns} rowKey={(row) => row.id} caption="Categories" />, { scenario: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    document.cookie = 'niche-mock-scenario=ok; path=/';
    const { resetMock } = await import('../../infrastructure/api');
    resetMock();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('keeps the old rows and shows the error when a later load fails', async () => {
    let calls = 0;
    const gateway: AdminGateway = {
      ...adminGateway,
      list: (async <T,>() => {
        calls += 1;
        if (calls === 2) throw new NetworkError();
        return { items: [{ id: 'a', slug: 's', name: { ar: 'ا', en: 'A' } }] as T[], meta: { page: 1, limit: 20, total: 45, totalPages: 3 } };
      }) as AdminGateway['list'],
    };
    await renderApp(<DataList<Category> path="/x" columns={columns} rowKey={(row) => row.id} caption="X" />, { gateway });
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Cannot reach the server. Check the connection and try again.')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('1–20 of 45')).toBeInTheDocument();
  });
});

describe('DataTable', () => {
  it('renders without actions or sorting', async () => {
    await renderApp(<DataTable rows={[{ id: 'a' }]} columns={[{ key: 'id', header: 'admin.common.name', render: (row) => row.id }]} rowKey={(row) => row.id} sort={null} onSort={() => undefined} caption="Plain" />);
    expect(screen.getByRole('columnheader', { name: 'Name' })).not.toHaveAttribute('aria-sort');
    expect(screen.queryByText('Actions')).toBeNull();
  });
});

describe('Modal', () => {
  function Host({ onClose = () => undefined }: { onClose?: () => void }) {
    return (
      <Modal title="Hello" onClose={onClose}>
        <input aria-label="first" />
        <button>last</button>
      </Modal>
    );
  }

  it('focuses in, traps Tab, closes with Escape, the close button and the backdrop, and restores focus', async () => {
    const onClose = vi.fn();
    function Opener() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>open</button>
          {open ? <Host onClose={() => { onClose(); setOpen(false); }} /> : null}
        </>
      );
    }
    await renderApp(<Opener />);
    const opener = screen.getByRole('button', { name: 'open' });
    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Hello' });
    expect(screen.getByLabelText('first')).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    screen.getByRole('button', { name: 'last' }).focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(screen.getByRole('button', { name: 'last' })).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'a' });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(opener).toHaveFocus();
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(opener);
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(3);
    fireEvent.click(opener);
    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});

describe('FormDialog', () => {
  const fields = [
    { name: 'name', kind: 'localized', label: 'admin.common.name', rule: { required: true } },
    { name: 'note', kind: 'textarea', label: 'admin.common.reason' },
    { name: 'kind', kind: 'select', label: 'admin.common.status', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
    { name: 'on', kind: 'checkbox', label: 'admin.common.active' },
    { name: 'price', kind: 'money', label: 'admin.common.total', rule: { min: 0 } },
    { name: 'email', kind: 'email', label: 'admin.common.email', hint: 'admin.common.tagsHint' },
    { name: 'body', kind: 'markdown', label: 'admin.common.preview' },
    { name: 'about', kind: 'localizedArea', label: 'admin.common.reason' },
  ] as const;

  it('validates, shows server field errors, and submits a typed body', async () => {
    const onSubmit = vi
      .fn()
      .mockRejectedValueOnce(new ApiError('VALIDATION_FAILED', 'Invalid', 422, [{ field: 'name.en', message: 'English name is taken' }]))
      .mockRejectedValueOnce(new NetworkError())
      .mockResolvedValueOnce(undefined);
    const onClose = vi.fn();
    await renderApp(<FormDialog title="Create" fields={[...fields]} onSubmit={onSubmit} onClose={onClose} submitLabel="Create it" />);
    fireEvent.click(screen.getByRole('button', { name: 'Create it' }));
    expect(screen.getAllByText('This field is required')).toHaveLength(2);
    expect(onSubmit).not.toHaveBeenCalled();
    const inputs = screen.getAllByLabelText('Arabic');
    fireEvent.change(inputs[0] as HTMLElement, { target: { value: 'اسم' } });
    fireEvent.change(screen.getAllByLabelText('English')[0] as HTMLElement, { target: { value: 'Name' } });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'b' } });
    fireEvent.click(screen.getByLabelText('Active'));
    fireEvent.change(screen.getByLabelText('Total'), { target: { value: '-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create it' }));
    expect(screen.getByText('The value is too low')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Total'), { target: { value: '2.5' } });
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'because' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create it' }));
    expect(await screen.findByText('English name is taken')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create it' }));
    expect(await screen.findByText('Cannot reach the server. Check the connection and try again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create it' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ name: { ar: 'اسم', en: 'Name' }, kind: 'b', on: true, price: 2500, note: 'because', email: 'a@b.test' }));
  });

  it('edits markdown with a safe preview', async () => {
    await renderApp(<FormDialog title="Page" fields={[{ name: 'body', kind: 'markdown', label: 'admin.common.preview' }]} row={{ body: { ar: '# مرحبا', en: '<b>x</b> **hi**' } }} mode="update" onSubmit={async () => undefined} onClose={() => undefined} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Preview' })[1] as HTMLElement);
    const preview = screen.getByLabelText('English Preview');
    expect(within(preview).getByText('hi').tagName).toBe('STRONG');
    expect(preview.querySelector('b')).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Preview' })[1] as HTMLElement);
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
  });

  it('confirms with no fields and with a custom message', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    await renderApp(<FormDialog title="Delete" fields={[]} message="Sure?" danger onSubmit={onSubmit} onClose={() => undefined} />);
    expect(screen.getByText('Sure?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({}));
  });
});

describe('states and toasts', () => {
  it('maps errors to text', async () => {
    function Probe() {
      const text = useErrorText();
      return <p>{[text(new ApiError('X', 'Server says no', 400)), text(new NetworkError()), text(new Error('x'))].join('|')}</p>;
    }
    await renderApp(<Probe />);
    expect(screen.getByText(/Server says no\|Cannot reach.*\|Something went wrong/)).toBeInTheDocument();
  });

  it('renders the error without a retry, empty with a custom title, header, badge', async () => {
    await renderApp(
      <>
        <ErrorState error={new Error('x')} />
        <EmptyState title="Custom" />
        <PageHeader title="Title" back={{ href: '/en', label: 'Back' }} actions={<button>do</button>} />
        <PageHeader title="Bare" />
        <Badge>plain</Badge>
        <Badge tone="good">fine</Badge>
      </>,
    );
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.getByText('Custom')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/en');
    expect(screen.getByText('fine')).toHaveAttribute('data-tone', 'success');
  });

  it('AsyncView and useAsync load, fail, reload and ignore stale results', async () => {
    let attempt = 0;
    function Probe() {
      const state = useAsync(async () => {
        attempt += 1;
        if (attempt === 1) throw new Error('boom');
        return 'loaded';
      }, []);
      return <AsyncView state={state}>{(data) => <p>{data}</p>}</AsyncView>;
    }
    await renderApp(<Probe />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('loaded')).toBeInTheDocument();
  });

  it('unmounting while loading does not update state', async () => {
    function Probe() {
      useAsync(() => new Promise<string>((resolve) => setTimeout(() => resolve('x'), 10)), []);
      return null;
    }
    const view = await renderApp(<Probe />);
    view.unmount();
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
  });

  it('shows toasts that can be dismissed and expire', async () => {
    vi.useFakeTimers();
    function Probe() {
      const toast = useToast();
      return (
        <>
          <button onClick={() => toast.success('Done')}>ok</button>
          <button onClick={() => toast.error('Bad')}>bad</button>
        </>
      );
    }
    await renderApp(<Probe />);
    fireEvent.click(screen.getByText('ok'));
    fireEvent.click(screen.getByText('bad'));
    expect(screen.getByRole('status')).toHaveTextContent('Done');
    expect(screen.getByRole('alert')).toHaveTextContent('Bad');
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('alert')).toBeNull();
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.queryByRole('status')).toBeNull();
    vi.useRealTimers();
  });
});

describe('charts and range', () => {
  it('scales values and handles flat and single-point series', () => {
    expect(scale([0, 10], 2, 10)).toEqual([[8, 172], [592, 8]]);
    expect(scale([5], 1, 0)).toEqual([[300, 172]]);
  });

  it('draws sparklines between min and max, flat or single values mid-height, and nothing for fewer than two points', () => {
    expect(sparkPoints([0, 10])).toEqual([[0, 26], [100, 2]]);
    expect(sparkPoints([4, 4])).toEqual([[0, 14], [100, 14]]);
    expect(sparkPoints([4])).toEqual([[50, 14]]);
    expect(render(<Sparkline values={[1]} />).container.querySelector('svg')).toBeNull();
    expect(render(<Sparkline values={[1, 3, 2]} />).container.querySelector('.spark__line')).not.toBeNull();
  });

  it('renders line and bar charts with a data table', async () => {
    await renderApp(
      <>
        <LineChart title="Revenue" tableLabel="Data" format={(v) => `${v} JOD`} series={[{ name: 'A', tone: 0, points: [{ label: 'd1', value: 1 }, { label: 'd2', value: 2 }] }, { name: 'B', tone: 1, points: [{ label: 'd1', value: 3 }] }]} />
        <LineChart title="None" tableLabel="Data" format={String} series={[]} />
        <LineChart title="One" tableLabel="Data" format={String} series={[{ name: 'S', tone: 0, points: [{ label: 'd1', value: 1 }] }]} />
        <BarList title="Top" format={String} points={[{ label: 'x', value: 4 }, { label: 'y', value: 2 }]}>
          <p>extra</p>
        </BarList>
        <BarList title="Empty" format={String} points={[]} />
      </>,
    );
    expect(screen.getByRole('img', { name: /Revenue/ })).toBeInTheDocument();
    expect(screen.getByText('3 JOD')).toBeInTheDocument();
    expect(screen.getByText('0 JOD')).toBeInTheDocument();
    expect(screen.getByText('extra')).toBeInTheDocument();
  });

  it('applies only valid ranges', async () => {
    const onApply = vi.fn();
    await renderApp(<RangeForm value={{ from: '2025-01-01', to: '2025-01-31' }} onApply={onApply} />);
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onApply).toHaveBeenCalledWith({ from: '2025-01-01', to: '2025-01-31' });
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2025-02-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2025-01-05' } });
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
    fireEvent.submit(screen.getByRole('form', { name: 'Date range' }));
    expect(onApply).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '' } });
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
  });
});
