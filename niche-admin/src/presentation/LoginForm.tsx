'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@niche/ui';
import { useAuth, useLocale } from './context';
import { useRouter } from './navigation';
import { useErrorText } from './kit/states';

/** Sign-in form. The access token stays in memory (see infrastructure/api.ts); the refresh cookie is set by the backend. */
export function LoginForm() {
  const { t, href } = useLocale();
  const auth = useAuth();
  const router = useRouter();
  const errorText = useErrorText();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (auth.status === 'authenticated') router.replace(href(''));
  }, [auth.status, router, href]);
  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await auth.login(email, password);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="login" onSubmit={onSubmit} aria-labelledby="login-title">
      <h1 id="login-title">{t('admin.login.title')}</h1>
      <label>
        {t('admin.login.email')}
        <input name="email" type="email" autoComplete="username" required dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} />
      </label>
      <label>
        {t('admin.login.password')}
        <input name="password" type="password" autoComplete="current-password" required dir="ltr" value={password} onChange={(event) => setPassword(event.target.value)} />
      </label>
      {error ? (
        <p className="field__error" role="alert">
          {error}
        </p>
      ) : null}
      <Button variant="primary" type="submit" disabled={busy}>
        {busy ? t('admin.common.saving') : t('admin.login.submit')}
      </Button>
    </form>
  );
}
