'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@niche/ui';
import { translate } from '@/i18n';
import { errorMessage } from '../../application/errors';
import { FormError, TextField } from '../forms/fields';
import { useAuth, useLocale, useServices, useToast } from '../providers/AppProviders';
import { AppLink } from '@/presentation/links';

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
    { href: 'orders', label: t('nav.orders') },
    { href: 'account/addresses', label: t('account.addresses') },
    { href: 'wishlist', label: t('nav.wishlist') },
    { href: 'notifications', label: t('nav.notifications') },
    { href: 'reviews', label: t('reviews.title') },
  ];

  return (
    <section className="section">
      <h1 className="section__title">{t('account.title')}</h1>
      <ul className="tiles tiles--links" aria-label={t('account.quick')}>
        {links.map((link) => (
          <li key={link.href}>
            <AppLink className="tile" href={`/${locale}/${link.href}`}>{link.label}</AppLink>
          </li>
        ))}
      </ul>
      <form className="form auth-card" onSubmit={save} noValidate data-dirty={dirty ? 'true' : undefined}>
        <h2>{t('account.profile')}</h2>
        <p className="ui-muted" dir="ltr">{customer.phone}</p>
        <TextField label={t('auth.firstName')} value={firstName} error={errors.firstName} autoComplete="given-name" onChange={(e) => setFirstName(e.target.value)} />
        <TextField label={t('auth.lastName')} value={lastName} error={errors.lastName} autoComplete="family-name" onChange={(e) => setLastName(e.target.value)} />
        <FormError message={error} />
        <Button type="submit" variant="primary" disabled={busy}>{t('account.save')}</Button>
      </form>
      <div className="form__actions">
        <Button onClick={() => leave(false)}>{t('auth.logout')}</Button>
        <Button onClick={() => leave(true)}>{t('auth.logoutAll')}</Button>
      </div>
    </section>
  );
}
