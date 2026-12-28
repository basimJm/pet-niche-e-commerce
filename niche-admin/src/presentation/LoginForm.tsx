import { type Locale } from '@niche/core';
import { translate } from '@/i18n';
import { Button } from '@niche/ui';

/** Static form for now; the auth flow is task A-02. */
export function LoginForm({ locale }: { locale: Locale }) {
  return (
    <form className="login" method="post" aria-labelledby="login-title">
      <h1 id="login-title">{translate(locale, 'admin.login.title')}</h1>
      <label>
        {translate(locale, 'admin.login.email')}
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label>
        {translate(locale, 'admin.login.password')}
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      <Button variant="primary" type="submit">
        {translate(locale, 'admin.login.submit')}
      </Button>
    </form>
  );
}
