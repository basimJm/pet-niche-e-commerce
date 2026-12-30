'use client';

import { useState } from 'react';
import { Button, StateMessage, Tag } from '@niche/ui';
import { translate } from '@/i18n';
import { errorMessage } from '../../application/errors';
import type { Address } from '../../domain/types';
import { AddressForm } from '../forms/AddressForm';
import { useLoad } from '../hooks/useLoad';
import { Async } from '../states/Async';
import { PageHeading } from '../PageHeading';
import { useLocale, useServices, useToast } from '../providers/AppProviders';
import { AppLink } from '@/presentation/links';

export function AddressesView({ limit }: { limit: number }) {
  const locale = useLocale();
  const { addresses } = useServices();
  const toast = useToast();
  const { state, retry, reload } = useLoad(() => addresses.list(), []);
  const [editing, setEditing] = useState<Address | 'new' | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);

  const act = async (run: () => Promise<unknown>, success: string) => {
    try {
      await run();
      toast(success);
      await reload();
    } catch (e) {
      toast(errorMessage(locale, e), 'error');
    }
  };

  return (
    <section className="section">
      <PageHeading title={t('account.addresses')} lead={t('account.addressesText')} back={<AppLink className="back-link" href={`/${locale}/account`}>{t('account.title')}</AppLink>} />
      <Async state={state} retry={retry}>
        {(list) => (
          <>
            {list.length === 0 && editing === null ? <StateMessage kind="empty" title={t('account.emptyAddresses')} action={<p>{t('account.emptyAddressesText')}</p>} /> : null}
            <ul className="address-list">
              {list.map((address) => (
                <li key={address.id} className="address-card">
                  <div>
                    <strong>{address.label ?? address.recipientName}</strong>
                    {address.isDefault ? <Tag tone="accent">{t('account.isDefault')}</Tag> : null}
                    <p>
                      {address.street}
                      {address.building ? `, ${address.building}` : ''}
                    </p>
                    <p className="ui-muted" dir="ltr">{address.phone}</p>
                  </div>
                  {deleting === address.id ? (
                    <div className="confirm" role="alertdialog" aria-label={t('account.deleteConfirm')}>
                      <strong>{t('account.deleteConfirm')}</strong>
                      <div className="form__actions">
                        <Button variant="primary" onClick={() => { setDeleting(null); void act(() => addresses.remove(address.id), t('account.deleted')); }}>{t('account.delete')}</Button>
                        <Button onClick={() => setDeleting(null)}>{t('account.cancel')}</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="form__actions">
                      <Button onClick={() => setEditing(address)}>{t('account.editAddress')}</Button>
                      {!address.isDefault ? <Button onClick={() => act(() => addresses.makeDefault(address.id), t('account.addressSaved'))}>{t('account.makeDefault')}</Button> : null}
                      <Button onClick={() => setDeleting(address.id)}>{t('account.delete')}</Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {editing ? (
              <AddressForm
                key={editing === 'new' ? 'new' : editing.id}
                locale={locale}
                mode="full"
                {...(editing === 'new' ? {} : { initial: editing })}
                submitLabel={t(editing === 'new' ? 'account.addAddress' : 'account.save')}
                onCancel={() => setEditing(null)}
                onSubmit={async (value) => {
                  if (editing === 'new') await addresses.create({ ...value, isDefault: list.length === 0 });
                  else await addresses.update(editing.id, value);
                  setEditing(null);
                  toast(t('account.addressSaved'));
                  await reload();
                }}
              />
            ) : list.length >= limit ? (
              <p className="ui-muted">{t('account.limit', { max: limit })}</p>
            ) : (
              <Button variant="primary" onClick={() => setEditing('new')}>{t('account.addAddress')}</Button>
            )}
          </>
        )}
      </Async>
    </section>
  );
}
