'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isNewVersion } from '../application/version';
import { BUILD_ID, VERSION_PATH } from '../infrastructure/build-id';
import { ui } from '../infrastructure/config';
import { useLocale } from './context';
import { usePathname } from './navigation';

/**
 * Detects a deployment while the tab stays open. The page is swapped only right after a navigation and never while a form holds
 * unsaved input; otherwise the admin is told and decides.
 */
export function VersionWatcher() {
  const { t } = useLocale();
  const pathname = usePathname();
  const [stale, setStale] = useState(false);
  const dirty = useRef(false);
  const lastPath = useRef(pathname);

  const check = useCallback(async () => {
    try {
      const response = await fetch(VERSION_PATH, { cache: 'no-store' });
      if (response.ok && isNewVersion(BUILD_ID, await response.json())) setStale(true);
    } catch {
      // Offline or server down: try again at the next tick.
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(check, ui.versionPollMs);
    const onVisible = () => document.visibilityState === 'visible' && void check();
    const onInput = () => (dirty.current = true);
    const onSubmit = () => (dirty.current = false);
    document.addEventListener('visibilitychange', onVisible);
    document.addEventListener('input', onInput);
    document.addEventListener('submit', onSubmit);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      document.removeEventListener('input', onInput);
      document.removeEventListener('submit', onSubmit);
    };
  }, [check]);

  useEffect(() => {
    const navigated = pathname !== lastPath.current;
    lastPath.current = pathname;
    if (navigated && stale && !dirty.current) window.location.reload();
    if (navigated) dirty.current = false;
  }, [stale, pathname]);

  if (!stale) return null;
  return (
    <p className="banner" role="status">
      {t('admin.common.newVersion')}
      <button type="button" className="link-button" onClick={() => window.location.reload()}>
        {t('admin.common.reload')}
      </button>
    </p>
  );
}
