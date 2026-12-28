'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Locale } from '@niche/core';
import { translate } from '@/i18n';
import { isNewVersion } from '../../application/version';
import { BUILD_ID, VERSION_PATH } from '../../infrastructure/build-id';
import { settings } from '../../infrastructure/settings';

/** Marks a form as having unsaved input so a deployment reload never wipes it. */
const DIRTY_SELECTOR = 'form[data-dirty="true"]';

/** Offline notice and new-deployment detection. */
export function StatusBanners({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const [online, setOnline] = useState(true);
  const [justBack, setJustBack] = useState(false);
  const [stale, setStale] = useState(false);
  const firstPath = useRef(pathname);

  useEffect(() => {
    setOnline(navigator.onLine);
    const off = () => setOnline(false);
    const on = () => {
      setOnline(true);
      setJustBack(true);
    };
    window.addEventListener('offline', off);
    window.addEventListener('online', on);
    return () => {
      window.removeEventListener('offline', off);
      window.removeEventListener('online', on);
    };
  }, []);

  const check = useCallback(async () => {
    try {
      const response = await fetch(VERSION_PATH, { cache: 'no-store' });
      if (response.ok && isNewVersion(BUILD_ID, await response.json())) setStale(true);
    } catch {
      // Offline or server down: try again at the next tick.
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(check, settings.versionPollMs);
    const onVisible = () => document.visibilityState === 'visible' && void check();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [check]);

  // Safe moment to swap versions: the visitor just navigated and has no unsaved form input.
  useEffect(() => {
    if (stale && pathname !== firstPath.current && !document.querySelector(DIRTY_SELECTOR)) window.location.reload();
  }, [stale, pathname]);

  return (
    <div className="banners">
      {!online ? (
        <p className="banner" data-kind="offline" role="alert">
          <strong>{translate(locale, 'states.offline')}</strong> {translate(locale, 'states.offlineText')}
        </p>
      ) : null}
      {online && justBack ? (
        <p className="banner" data-kind="success" role="status">
          {translate(locale, 'states.back')}
          <button type="button" onClick={() => setJustBack(false)}>{translate(locale, 'states.dismiss')}</button>
        </p>
      ) : null}
      {stale ? (
        <p className="banner" data-kind="update" role="status">
          {translate(locale, 'states.newVersion')}
          <button type="button" onClick={() => window.location.reload()}>{translate(locale, 'states.reload')}</button>
        </p>
      ) : null}
    </div>
  );
}
