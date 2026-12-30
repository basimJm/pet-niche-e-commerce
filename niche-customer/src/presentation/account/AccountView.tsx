'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Icon } from '@niche/ui';
import { translate } from '@/i18n';
import { errorMessage } from '../../application/errors';
import { FormError, TextField } from '../forms/fields';
import { useAuth, useLocale, useServices, useToast } from '../providers/AppProviders';
import { AppLink } from '@/presentation/links';
import { PageHeading } from '../PageHeading';

export function AccountView() {
  const locale = useLocale();
  const router = useRouter();
  const { auth: gateway } = useServices();
  const auth = useAuth();
  const toast = useToast();
  const customer = auth.customer as NonNullable<typeof auth.customer>; // rendered behind RequireAuth
  const [firstName, setFirstName] = useState(customer.firstName);
  const [lastName, setLastName] = useState(customer.lastName);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);
  const dirty = firstName !== customer.firstName || lastName !== customer.lastName;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!firstName.trim()) next.firstName = t('account.required');
    if (!lastName.trim()) next.lastName = t('account.required');
    setErrors(next);
    setError(null);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    try {
      auth.setCustomer(await gateway.updateProfile({ firstName: firstName.trim(), lastName: lastName.trim() }));
      toast(t('account.saved'));
    } catch (e) {
      setError(errorMessage(locale, e));
    } finally {
      setBusy(false);
    }
  };

  const leave = async (all: boolean) => {
    // Leave the private page first, otherwise the guard would bounce a signed-out visitor to the login page.
    router.replace(`/${locale}`);
    try {
      await (all ? auth.signOutAll() : auth.signOut());
    } catch {
      // The local session is cleared either way.
    }
    toast(t('auth.signedOut'));
  };

  const links = [
    { href: 'orders', label: t('nav.orders'), icon: 'package' },
    { href: 'account/addresses', label: t('account.addresses'), icon: 'home' },
    { href: 'wishlist', label: t('nav.wishlist'), icon: 'heart' },
    { href: 'notifications', label: t('nav.notifications'), icon: 'bell' },
    { href: 'reviews', label: t('reviews.title'), icon: 'star' },
  ] as const;

  return (
    <section className="section">
      <PageHeading title={t('account.title')} lead={`${customer.firstName} ${customer.lastName}`} />
      <ul className="hub" aria-label={t('account.quick')}>
        {links.map((link) => (
          <li key={link.href}>
            <AppLink className="hub__link" href={`/${locale}/${link.href}`}>
              <span className="hub__icon"><Icon name={link.icon} size={22} /></span>
              <span>{link.label}</span>
              <Icon name="chevron-right" size={18} />
            </AppLink>
          </li>
        ))}
      </ul>
      <form className="form panel-card" onSubmit={save} noValidate data-dirty={dirty ? 'true' : undefined}>
        <h2>{t('account.profile')}</h2>
        <p className="ui-muted" dir="ltr">{customer.phone}</p>
        <div className="form__row">
          <TextField label={t('auth.firstName')} value={firstName} error={errors.firstName} autoComplete="given-name" onChange={(e) => setFirstName(e.target.value)} />
          <TextField label={t('auth.lastName')} value={lastName} error={errors.lastName} autoComplete="family-name" onChange={(e) => setLastName(e.target.value)} />
        </div>
        <FormError message={error} />
        <div className="form__actions">
          <Button type="submit" variant="primary" disabled={busy}>{t('account.save')}</Button>
        </div>
      </form>
      <div className="form__actions">
        <Button onClick={() => leave(false)}>{t('auth.logout')}</Button>
        <Button variant="ghost" onClick={() => leave(true)}>{t('auth.logoutAll')}</Button>
      </div>
    </section>
  );
}
