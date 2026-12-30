'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, type Locale } from '@niche/core';
import { Button } from '@niche/ui';
import { translate } from '@/i18n';
import { errorMessage } from '../../application/errors';
import { normalizePhone } from '../../domain/phone';
import type { AddressInput } from '../../domain/types';
import { settings } from '../../infrastructure/settings';
import { AddressForm } from '../forms/AddressForm';
import { FormError, TextField } from '../forms/fields';
import { PawIcon } from '../icons';
import { useAuth, useServices, useToast } from '../providers/AppProviders';

type Step = { name: 'phone' } | { name: 'code' } | { name: 'register'; token: string };

/** Calm split layout: a sage brand panel (hidden on phones) next to the form card. */
function AuthShell({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <div className="auth">
      <div className="auth__panel" aria-hidden="true">
        <PawIcon />
        <span data-text={translate(locale, 'footer.tagline')} className="auth__tagline" />
      </div>
      {children}
    </div>
  );
}

/** Phone, then one-time code, then (new customers only) name and first address. */
export function LoginFlow({ locale, next }: { locale: Locale; next: string }) {
  const router = useRouter();
  const { auth: gateway } = useServices();
  const auth = useAuth();
  const toast = useToast();
  const [step, setStep] = useState<Step>({ name: 'phone' });
  const [phoneInput, setPhoneInput] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [names, setNames] = useState({ firstName: '', lastName: '' });
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (auth.status === 'authed' && step.name !== 'register') router.replace(next);
  }, [auth.status, step.name, next, router]);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const fail = (error: unknown) => setFormError(errorMessage(locale, error));

  const requestCode = async (event?: FormEvent) => {
    event?.preventDefault();
    const normalized = normalizePhone(phoneInput);
    setFormError(null);
    if (!normalized) return setFieldError(translate(locale, 'auth.invalidPhone'));
    setFieldError(undefined);
    setBusy(true);
    try {
      const result = await gateway.requestOtp(normalized);
      setPhone(normalized);
      setWait(result.resendAfterSeconds || settings.resendFallbackSeconds);
      setCode('');
      setStep({ name: 'code' });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (code.length !== settings.otpLength) return setFieldError(translate(locale, 'auth.invalidCode', { length: settings.otpLength }));
    setFieldError(undefined);
    setBusy(true);
    try {
      const result = await gateway.verifyOtp(phone, code);
      if (result.isNewUser) setStep({ name: 'register', token: result.registrationToken });
      else {
        auth.signIn(result.customer);
        toast(translate(locale, 'auth.welcome'));
        router.replace(next);
      }
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  if (step.name === 'phone') {
    return (
      <AuthShell locale={locale}>
      <form className="form auth-card" onSubmit={requestCode} noValidate>
        <h1>{translate(locale, 'auth.loginTitle')}</h1>
        <p className="ui-muted">{translate(locale, 'auth.loginText')}</p>
        <TextField label={translate(locale, 'auth.phone')} hint={translate(locale, 'auth.phoneHint')} error={fieldError} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} />
        <FormError message={formError} />
        <Button type="submit" variant="primary" disabled={busy}>
          {translate(locale, 'auth.sendCode')}
        </Button>
      </form>
      </AuthShell>
    );
  }

  if (step.name === 'code') {
    return (
      <AuthShell locale={locale}>
      <form className="form auth-card" onSubmit={verify} noValidate>
        <h1>{translate(locale, 'auth.codeTitle')}</h1>
        <p className="ui-muted">{translate(locale, 'auth.codeText', { length: settings.otpLength, phone })}</p>
        <TextField label={translate(locale, 'auth.code')} error={fieldError} inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={settings.otpLength} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
        <FormError message={formError} />
        <Button type="submit" variant="primary" disabled={busy}>
          {translate(locale, 'auth.verify')}
        </Button>
        <div className="form__actions">
          <Button disabled={wait > 0 || busy} onClick={() => requestCode()}>
            {wait > 0 ? translate(locale, 'auth.resendIn', { seconds: wait }) : translate(locale, 'auth.resend')}
          </Button>
          <Button onClick={() => setStep({ name: 'phone' })}>{translate(locale, 'auth.changePhone')}</Button>
        </div>
      </form>
      </AuthShell>
    );
  }

  const register = async (address: AddressInput) => {
    if (!names.firstName.trim() || !names.lastName.trim()) {
      setFieldError(translate(locale, 'auth.nameRequired'));
      throw new ApiError('VALIDATION_FAILED', translate(locale, 'auth.nameRequired'), 422);
    }
    setFieldError(undefined);
    const profile = await gateway.register({ registrationToken: step.token, firstName: names.firstName.trim(), lastName: names.lastName.trim(), address });
    auth.signIn(profile);
    toast(translate(locale, 'auth.created'));
    router.replace(next);
  };

  return (
    <AuthShell locale={locale}>
    <div className="auth-card">
      <h1>{translate(locale, 'auth.registerTitle')}</h1>
      <p className="ui-muted">{translate(locale, 'auth.registerText')}</p>
      <div className="form">
        <div className="form__row">
          <TextField label={translate(locale, 'auth.firstName')} autoComplete="given-name" value={names.firstName} error={fieldError} onChange={(e) => setNames({ ...names, firstName: e.target.value })} />
          <TextField label={translate(locale, 'auth.lastName')} autoComplete="family-name" value={names.lastName} onChange={(e) => setNames({ ...names, lastName: e.target.value })} />
        </div>
      </div>
      <AddressForm locale={locale} mode="registration" submitLabel={translate(locale, 'auth.finish')} onSubmit={register} />
    </div>
    </AuthShell>
  );
}
