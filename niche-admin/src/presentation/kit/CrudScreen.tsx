'use client';
import { useState, type ReactNode } from 'react';
import { Button } from '@niche/ui';
import type { MessageKey } from '@/i18n';
import type { FieldSpec, Values } from '../../domain/form';
import { useGateway, useLocale, useToast } from '../context';
import { DataList, type Column, type FilterSpec } from './DataTable';
import { FormDialog } from './Form';
import { PageHeader } from './states';

export interface CrudConfig<T> {
  title: MessageKey;
  path: string;
  columns: Column<T>[];
  fields: FieldSpec[];
  sort?: string;
  searchable?: boolean;
  filters?: FilterSpec[];
  /** Hide create/edit/delete buttons that the backend does not support for this collection. */
  canCreate?: boolean;
  canDelete?: boolean;
  /** Extra per-row buttons (detail links, toggles). */
  rowExtra?: (row: T, reload: () => void) => ReactNode;
  /** Label for the create button and dialog title. */
  createLabel: MessageKey;
  editLabel: MessageKey;
}

type Dialog = { kind: 'create' } | { kind: 'edit'; row: Values & { id: string } } | { kind: 'delete'; row: Values & { id: string } } | null;

/** List with create, edit and delete dialogs, driven by one config per collection. */
export function CrudScreen<T extends { id: string }>({ config, level = 1 }: { config: CrudConfig<T>; level?: 1 | 2 }) {
  const { t } = useLocale();
  const gateway = useGateway();
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [version, setVersion] = useState(0);
  const done = (message: string) => {
    setVersion((n) => n + 1);
    toast.success(message);
  };
  const { canCreate = true, canDelete = true } = config;
  return (
    <>
      <PageHeader
        title={t(config.title)}
        level={level}
        actions={
          canCreate ? (
            <Button variant="primary" onClick={() => setDialog({ kind: 'create' })}>
              {t(config.createLabel)}
            </Button>
          ) : null
        }
      />
      <DataList<T>
        path={config.path}
        columns={config.columns}
        rowKey={(row) => row.id}
        caption={t(config.title)}
        sort={config.sort}
        searchable={config.searchable}
        filters={config.filters}
        version={version}
        emptyAction={
          canCreate ? (
            <Button variant="primary" onClick={() => setDialog({ kind: 'create' })}>
              {t(config.createLabel)}
            </Button>
          ) : undefined
        }
        actions={(row, reload) => (
          <>
            {config.rowExtra?.(row, reload)}
            <Button onClick={() => setDialog({ kind: 'edit', row: row as unknown as Values & { id: string } })}>{t('admin.common.edit')}</Button>
            {canDelete ? <Button onClick={() => setDialog({ kind: 'delete', row: row as unknown as Values & { id: string } })}>{t('admin.common.delete')}</Button> : null}
          </>
        )}
      />
      {dialog?.kind === 'create' ? (
        <FormDialog
          title={t(config.createLabel)}
          fields={config.fields}
          mode="create"
          submitLabel={t('admin.common.create')}
          onClose={() => setDialog(null)}
          onSubmit={async (body) => {
            await gateway.send('POST', config.path, body);
            done(t('admin.common.saved'));
          }}
        />
      ) : null}
      {dialog?.kind === 'edit' ? (
        <FormDialog
          title={t(config.editLabel)}
          fields={config.fields}
          row={dialog.row}
          mode="update"
          submitLabel={t('admin.common.save')}
          onClose={() => setDialog(null)}
          onSubmit={async (body) => {
            await gateway.send('PATCH', `${config.path}/${dialog.row.id}`, body);
            done(t('admin.common.saved'));
          }}
        />
      ) : null}
      {dialog?.kind === 'delete' ? (
        <FormDialog
          title={t('admin.common.delete')}
          fields={[]}
          message={t('admin.common.confirmDelete')}
          submitLabel={t('admin.common.delete')}
          danger
          onClose={() => setDialog(null)}
          onSubmit={async () => {
            await gateway.send('DELETE', `${config.path}/${dialog.row.id}`);
            done(t('admin.common.deleted'));
          }}
        />
      ) : null}
    </>
  );
}
