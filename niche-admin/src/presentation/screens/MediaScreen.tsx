'use client';
import { useRef, useState } from 'react';
import type { AdminComponents } from '@niche/api-client';
import { Button } from '@niche/ui';
import { ui } from '../../infrastructure/config';
import { useGateway, useLocale, useToast } from '../context';
import { DataList, type Column } from '../kit/DataTable';
import { FormDialog } from '../kit/Form';
import { Badge, PageHeader, useErrorText } from '../kit/states';
import { Thumb } from './crud';

type Media = AdminComponents['schemas']['AdminMedia'];

/** Media library: upload, replace the file of an item (same id, so every product keeps its picture) and delete unused items. */
export function MediaScreen() {
  const { t, date } = useLocale();
  const gateway = useGateway();
  const toast = useToast();
  const errorText = useErrorText();
  const [version, setVersion] = useState(0);
  const [removing, setRemoving] = useState<Media | null>(null);
  const [replacing, setReplacing] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const send = async (file: File, target: string | null) => {
    if (file.size > ui.maxUploadBytes) {
      toast.error(t('admin.media.tooBig', { size: String(ui.maxUploadBytes / (1024 * 1024)) }));
      return;
    }
    try {
      await (target ? gateway.upload('PUT', `/media/${target}/file`, file) : gateway.upload('POST', '/media', file));
      toast.success(t(target ? 'admin.media.replaced' : 'admin.media.uploaded'));
      setVersion((n) => n + 1);
    } catch (error) {
      toast.error(errorText(error));
    }
  };
  const onFile = (file: File | undefined) => {
    const target = replacing;
    setReplacing(null);
    if (file) void send(file, target);
  };
  const pick = (target: string | null) => {
    setReplacing(target);
    input.current?.click();
  };

  const columns: Column<Media>[] = [
    { key: 'preview', header: 'admin.media.preview', render: (row) => <Thumb media={row} /> },
    { key: 'id', header: 'admin.media.id', render: (row) => <bdi>{row.id}</bdi> },
    { key: 'kind', header: 'admin.media.kind', render: (row) => t(`admin.media.${row.kind}`) },
    { key: 'size', header: 'admin.media.dimensions', render: (row) => (row.kind === 'image' && row.width && row.height ? <bdi>{`${row.width} × ${row.height}`}</bdi> : '–') },
    { key: 'attached', header: 'admin.media.usage', render: (row) => <Badge tone={row.attached ? 'info' : 'neutral'}>{t(row.attached ? 'admin.media.inUse' : 'admin.media.unused')}</Badge> },
    { key: 'createdAt', header: 'admin.common.date', sort: 'createdAt', render: (row) => date(row.createdAt) },
  ];
  return (
    <>
      <PageHeader
        title={t('admin.nav.media')}
        actions={
          <Button variant="primary" onClick={() => pick(null)}>
            {t('admin.media.upload')}
          </Button>
        }
      />
      <input ref={input} type="file" accept="image/*" hidden aria-label={t('admin.media.file')} onChange={(event) => {
        const picked = event.target.files?.[0];
        event.target.value = '';
        onFile(picked);
      }} />
      <DataList<Media>
        path="/media"
        columns={columns}
        rowKey={(row) => row.id}
        caption={t('admin.nav.media')}
        sort="-createdAt"
        version={version}
        filters={[{ name: 'attached', label: 'admin.media.usage', options: [{ value: 'true', label: t('admin.media.inUse') }, { value: 'false', label: t('admin.media.unused') }] }]}
        emptyAction={
          <Button variant="primary" onClick={() => pick(null)}>
            {t('admin.media.upload')}
          </Button>
        }
        actions={(row) => (
          <>
            {row.kind === 'image' ? (
              <Button onClick={() => pick(row.id)} aria-label={`${t('admin.media.replace')} ${row.id}`}>
                {t('admin.media.replace')}
              </Button>
            ) : null}
            <Button onClick={() => setRemoving(row)} aria-label={`${t('admin.common.delete')} ${row.id}`}>
              {t('admin.common.delete')}
            </Button>
          </>
        )}
      />
      {removing ? (
        <FormDialog
          title={t('admin.common.delete')}
          fields={[]}
          message={t(removing.attached ? 'admin.media.deleteInUse' : 'admin.common.confirmDelete')}
          danger
          onSubmit={async () => {
            await gateway.send('DELETE', `/media/${removing.id}`);
            toast.success(t('admin.common.deleted'));
            setVersion((n) => n + 1);
          }}
          onClose={() => setRemoving(null)}
        />
      ) : null}
    </>
  );
}
