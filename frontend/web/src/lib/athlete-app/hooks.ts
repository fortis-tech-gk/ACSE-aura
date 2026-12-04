'use client';
/**
 * Data hooks of the AURA Athletes app, website versions:
 *  - useCachedFetch: "stale-while-revalidate" for read-only screens (results, standings,
 *    certificate) — shows the last saved copy instantly (works offline), refreshes in the
 *    background, and optionally polls while the page is visible.
 *  - usePedData: a PED API path; reloads when the path changes, when the page comes back,
 *    when a PED push arrives and (optionally) every `pollMs`.
 *  - useNow: the current time, refreshed every `everyMs`.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api';
import { usePedSession } from './ped-session';
import { onPush } from './push';
import { store } from './storage';

export function useNow(everyMs = 30000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

/** Cache keys of the read-only screens (also filled in the background, see prefetchScreens) */
export const CACHE_KEYS = { performance: '@aura/performance', leaderboard: '@aura/leaderboard', certificate: '@aura/certificate' } as const;

/**
 * Save Results and Standings in the background whenever the pass refreshes (and they are over
 * 10 minutes old), so those tabs also open with no signal at the venue — even if never opened.
 */
export async function prefetchScreens(token: string): Promise<void> {
  const jobs: [string, string, string | null][] = [
    [CACHE_KEYS.performance, '/athlete/performance', token],
    [CACHE_KEYS.leaderboard, '/live/leaderboard', null],
  ];
  for (const [key, path, auth] of jobs) {
    try {
      const at = JSON.parse(store.get(key) || 'null')?.at || 0;
      if (Date.now() - at < 10 * 60 * 1000) continue;
      const data = await api(path, { token: auth, retries: 0 });
      store.set(key, JSON.stringify({ data, at: Date.now() }));
    } catch {
      return; // weak network: the screens load themselves when opened
    }
  }
}

export function useCachedFetch<T>(cacheKey: string, path: string, opts: { token?: string | null; pollMs?: number; enabled?: boolean } = {}) {
  const { token, pollMs, enabled = true } = opts;
  const [data, setData] = useState<T | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const again = useRef(false);
  const loadRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    try {
      const raw = store.get(cacheKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      /* eslint-disable react-hooks/set-state-in-effect -- storage is only readable in the browser */
      setData((d) => d ?? parsed.data);
      setSavedAt((t) => t ?? parsed.at);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {
      // ignore bad cache
    }
  }, [cacheKey]);

  const load = useCallback(async (): Promise<void> => {
    if (!enabled) return;
    if (busy.current) {
      // A refresh asked for while one is running: run once more afterwards so the screen ends up current
      again.current = true;
      return;
    }
    busy.current = true;
    setLoading(true);
    try {
      const fresh = await api<T>(path, { token });
      const at = Date.now();
      setData(fresh);
      setSavedAt(at);
      setOffline(false);
      setError(null);
      store.set(cacheKey, JSON.stringify({ data: fresh, at }));
    } catch (e) {
      if (e instanceof ApiError && e.offline) setOffline(true);
      else setError(e instanceof Error ? e.message : 'Could not load.');
    } finally {
      busy.current = false;
      setLoading(false);
    }
    if (again.current) {
      again.current = false;
      await loadRef.current();
    }
  }, [enabled, path, token, cacheKey]);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  // Load on open; poll while the page is visible; reload when it comes back
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetching on open is the point (state is set after the request)
    load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    const t = pollMs
      ? setInterval(() => {
          if (document.visibilityState === 'visible') load();
        }, pollMs)
      : null;
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (t) clearInterval(t);
    };
  }, [load, pollMs]);

  return { data, savedAt, loading, offline, error, reload: load };
}

type Loaded<T> = { path: string; data: T | null; error: string | null };

/** Data loaded for another path (e.g. the Men's list after switching to Women) is never shown */
export function usePedData<T>(path: string, pollMs = 0) {
  const { call, status } = usePedSession();
  const [loaded, setLoaded] = useState<Loaded<T>>({ path: '', data: null, error: null });
  const [loading, setLoading] = useState(false);
  const current = useRef(path);

  const load = useCallback(
    async (p: string) => {
      setLoading(true);
      try {
        const d = await call<T>(p);
        if (current.current === p) setLoaded({ path: p, data: d, error: null });
      } catch (e) {
        const msg = e instanceof ApiError ? e.message : 'Could not load. Tap refresh to try again.';
        if (current.current === p) setLoaded((prev) => ({ path: p, data: prev.path === p ? prev.data : null, error: msg }));
      } finally {
        if (current.current === p) setLoading(false);
      }
    },
    [call]
  );

  const reload = useCallback(() => load(current.current), [load]);

  useEffect(() => {
    current.current = path;
    // Fetching on path change is the point of this effect (the spinner state is set inside load)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (status === 'signedIn') load(path);
  }, [path, status, load]);

  useEffect(() => {
    if (status !== 'signedIn') return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    const off = onPush((d) => {
      if (String(d.kind || '').startsWith('ped-')) reload();
    });
    const timer = pollMs
      ? setInterval(() => {
          if (document.visibilityState === 'visible') reload();
        }, pollMs)
      : null;
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      off();
      if (timer) clearInterval(timer);
    };
  }, [status, reload, pollMs]);

  const mine = loaded.path === path;
  return { data: mine ? loaded.data : null, error: mine ? loaded.error : null, loading, reload };
}
