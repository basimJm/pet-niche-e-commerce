'use client';
import { useState } from 'react';
import type { AdminComponents } from '@niche/api-client';
import { Button } from '@niche/ui';
import type { FieldSpec } from '../../domain/form';
import { useGateway, useLocale, useToast } from '../context';
import { DataList, type Column } from '../kit/DataTable';
import { FormDialog, InlineForm } from '../kit/Form';
import { AsyncView, Badge, PageHeader } from '../kit/states';
import { useAsync } from '../kit/useAsync';

type S = AdminComponents['schemas'];
type Setting = S['AdminSetting'];
type Failed = S['AdminOutboxFailedEvent'];

function SettingForm({ setting, onSaved }: { setting: Setting; onSaved: () => void }) {
  const { t, date } = useLocale();
  const gateway = useGateway();
  const toast = useToast();
  const field: FieldSpec = { name: 'value', kind: 'number', label: 'admin.settings.value', rule: { required: true, min: setting.min, max: setting.max } };
  return (
    <section className="panel" aria-labelledby={`setting-${setting.key}`}>
      <h2 id={`setting-${setting.key}`}>
        <code>{setting.key}</code>
      </h2>
      <p>{setting.description}</p>
      <p className="muted">
        {t('admin.settings.limits', { min: setting.min, max: setting.max, default: setting.default })}
        {setting.updatedAt ? ` · ${t('admin.settings.updated', { date: date(setting.updatedAt, true) })}` : ''}
      </p>
      <InlineForm
        key={`${setting.value}-${setting.updatedAt}`}
        fields={[field]}
        row={{ value: setting.value }}
        onSubmit={async (body) => {
          await gateway.send('PATCH', `/settings/${setting.key}`, { value: body.value });
          toast.success(t('admin.common.saved'));
          onSaved();
        }}
      />
    </section>
  );
}

export function SettingsScreen() {
  const { t } = useLocale();
  const gateway = useGateway();
  const state = useAsync(() => gateway.get<Setting[]>('/settings'), []);
  return (
    <>
      <PageHeader title={t('admin.nav.settings')} />
      <AsyncView state={state} rows={3}>
        {(settings) => (
          <div className="detail">
            {settings.map((setting) => (
              <SettingForm key={setting.key} setting={setting} onSaved={state.reload} />
            ))}
          </div>
        )}
      </AsyncView>
    </>
  );
}

type Action = 'reindex' | 'reconcile' | { retry: string[] | null } | null;

export function SystemScreen() {
  const { t, number, date } = useLocale();
  const gateway = useGateway();
  const toast = useToast();
  const [action, setAction] = useState<Action>(null);
  const [version, setVersion] = useState(0);
  const status = useAsync(() => gateway.get<S['AdminSearchStatus']>('/search/status'), [version]);
  const refresh = () => setVersion((n) => n + 1);
  const columns: Column<Failed>[] = [
    { key: 'type', header: 'admin.system.eventType', render: (row) => <code>{row.type}</code> },
    { key: 'aggregate', header: 'admin.system.aggregate', render: (row) => <bdi>{row.aggregateId}</bdi> },
    { key: 'attempts', header: 'admin.system.attempts', render: (row) => <span className="num">{number(row.attempts)}</span> },
    { key: 'error', header: 'admin.system.lastError', render: (row) => <span className="clamp">{row.lastError ?? '–'}</span> },
    { key: 'failedAt', header: 'admin.system.failedAt', render: (row) => date(row.failedAt, true) },
  ];
  const run = async (path: string, body: unknown, message: string) => {
    await gateway.send('POST', path, body);
    toast.success(message);
    refresh();
  };
  return (
    <>
      <PageHeader title={t('admin.nav.system')} />
      <section className="panel" aria-labelledby="system-search">
        <header className="panel__head">
          <h2 id="system-search">{t('admin.system.search')}</h2>
          <div className="actions">
            <Button onClick={() => setAction('reconcile')}>{t('admin.system.reconcile')}</Button>
            <Button variant="primary" onClick={() => setAction('reindex')}>
              {t('admin.system.reindex')}
            </Button>
          </div>
        </header>
        <AsyncView state={status} rows={2}>
          {(data) => (
            <>
              <dl className="cards" aria-label={t('admin.system.search')}>
                <div className="card">
                  <dt>{t('admin.system.engine')}</dt>
                  <dd>
                    <Badge tone={data.engine === 'up' ? 'good' : 'bad'}>{t(`admin.system.engine_${data.engine}`)}</Badge>
                  </dd>
                </div>
                <div className="card">
                  <dt>{t('admin.system.indexed')}</dt>
                  <dd>
                    {data.indexedDocuments === null ? '–' : number(data.indexedDocuments)}
                    <small>{t('admin.system.published', { count: number(data.publishedProducts) })}</small>
                  </dd>
                </div>
                <div className="card">
                  <dt>{t('admin.system.inSync')}</dt>
                  <dd>
                    <Badge tone={data.inSync ? 'good' : 'warn'}>{t(data.inSync ? 'admin.system.yes' : 'admin.system.no')}</Badge>
                  </dd>
                </div>
                <div className="card">
                  <dt>{t('admin.system.syncStatus')}</dt>
                  <dd>
                    <Badge tone={data.sync.status === 'ok' ? 'good' : 'warn'}>{t(`admin.system.sync_${data.sync.status}`)}</Badge>
                    <small>{t('admin.system.queue', { pending: number(data.sync.pendingEvents), failed: number(data.sync.failedEvents) })}</small>
                  </dd>
                </div>
              </dl>
              {data.sync.lastReconcile ? (
                <p className="muted">
                  {t('admin.system.lastReconcile', {
                    date: date(data.sync.lastReconcile.at, true),
                    missing: number(data.sync.lastReconcile.missing),
                    outdated: number(data.sync.lastReconcile.outdated),
                    extra: number(data.sync.lastReconcile.extra),
                    fixed: number(data.sync.lastReconcile.fixed),
                  })}
                </p>
              ) : null}
            </>
          )}
        </AsyncView>
      </section>
      <section aria-labelledby="system-outbox">
        <header className="panel__head">
          <h2 id="system-outbox">{t('admin.system.outbox')}</h2>
          <Button onClick={() => setAction({ retry: null })}>{t('admin.system.retryAll')}</Button>
        </header>
        <DataList<Failed>
          path="/outbox/failed"
          columns={columns}
          rowKey={(row) => row.id}
          caption={t('admin.system.outbox')}
          version={version}
          actions={(row) => (
            <Button onClick={() => setAction({ retry: [row.id] })} aria-label={`${t('admin.system.retry')} ${row.type}`}>
              {t('admin.system.retry')}
            </Button>
          )}
        />
      </section>
      {action === 'reindex' ? <FormDialog title={t('admin.system.reindex')} fields={[]} message={t('admin.system.reindexMessage')} onSubmit={() => run('/search/reindex', undefined, t('admin.system.reindexQueued'))} onClose={() => setAction(null)} /> : null}
      {action === 'reconcile' ? <FormDialog title={t('admin.system.reconcile')} fields={[]} message={t('admin.system.reconcileMessage')} onSubmit={() => run('/search/reconcile', undefined, t('admin.system.reconcileDone'))} onClose={() => setAction(null)} /> : null}
      {typeof action === 'object' && action ? (
        <FormDialog
          title={t('admin.system.retry')}
          fields={[]}
          message={t(action.retry ? 'admin.system.retryOneMessage' : 'admin.system.retryAllMessage')}
          onSubmit={() => run('/outbox/retry', action.retry ? { ids: action.retry } : {}, t('admin.system.retried'))}
          onClose={() => setAction(null)}
        />
      ) : null}
    </>
  );
}
