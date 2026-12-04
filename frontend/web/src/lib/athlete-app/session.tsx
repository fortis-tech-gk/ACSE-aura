'use client';
/**
 * Athlete session (website version of the app's lib/athlete-session.tsx): auth token and the
 * cached profile in localStorage (so the pass and schedule open with no internet), background
 * refresh, and web push registration. Reminders are sent by the server as web push.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError } from './api';
import { clearRulesAccepted } from './misc';
import { CACHE_KEYS, prefetchScreens } from './hooks';
import { clearSavedPhoto, useLocalReminders } from './offline';
import { onPush, pushRegisteredHere, registerPushToken, unregisterPushToken } from './push';
import { store } from './storage';
import type { AthleteMe } from './types';

const TOKEN_KEY = 'aura_athlete_token';
const CACHE_KEY = '@aura/athlete-me';
/**
 * The pass, QR and schedule are saved on the device, so the profile only needs refreshing for
 * schedule changes (heats, lanes, call room times). Live results have their own screens.
 */
const REFRESH_EVERY_MS = 30 * 60 * 1000;
/** Coming back to the app refreshes only when the saved copy is at least this old */
const FOREGROUND_REFRESH_AFTER_MS = 10 * 60 * 1000;

type Status = 'loading' | 'signedOut' | 'signedIn';
export type LoginInput = { bib: string; dob: string } | { qrToken: string };

type Ctx = {
  status: Status;
  me: AthleteMe | null;
  lastSyncedAt: number | null;
  refreshing: boolean;
  offline: boolean;
  /** The server no longer accepts the saved login. The saved pass stays on screen until they log in again. */
  loginExpired: boolean;
  token: string | null;
  login: (input: LoginInput) => Promise<void>;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const AthleteSessionContext = createContext<Ctx | null>(null);

export function AthleteSessionProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [token, setToken] = useState<string | null>(null);
  const [me, setMe] = useState<AthleteMe | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [loginExpired, setLoginExpired] = useState(false);
  const tokenRef = useRef<string | null>(null);
  const inFlight = useRef(false);
  const lastSyncedRef = useRef<number | null>(null);

  const clearLocal = useCallback(() => {
    tokenRef.current = null;
    setToken(null);
    setMe(null);
    setLastSyncedAt(null);
    lastSyncedRef.current = null;
    setLoginExpired(false);
    store.remove(TOKEN_KEY);
    store.remove(CACHE_KEY);
    clearSavedPhoto();
    Object.values(CACHE_KEYS).forEach((k) => store.remove(k));
    // The next athlete to log in on this device reads and accepts the rules too
    clearRulesAccepted();
    setStatus('signedOut');
  }, []);

  const applyProfile = useCallback((data: AthleteMe) => {
    setMe(data);
    const at = Date.now();
    setLastSyncedAt(at);
    lastSyncedRef.current = at;
    setOffline(false);
    setLoginExpired(false);
    store.set(CACHE_KEY, JSON.stringify({ data, at }));
  }, []);

  const fetchProfile = useCallback(
    async (authToken: string) => {
      const data = await api<AthleteMe>('/athlete/me', { token: authToken });
      applyProfile(data);
      return data;
    },
    [applyProfile]
  );

  const refresh = useCallback(async () => {
    const t = tokenRef.current;
    if (!t || inFlight.current) return;
    inFlight.current = true;
    setRefreshing(true);
    try {
      await fetchProfile(t);
      registerPushToken(t);
      prefetchScreens(t);
    } catch (e) {
      if (e instanceof ApiError && e.offline) setOffline(true);
      // Expired or rejected login: keep the saved pass on screen (the venue may have no network
      // to log in again) and ask them to log in when they can.
      else if (e instanceof ApiError && (e.status === 401 || e.status === 403)) setLoginExpired(true);
      // Profile removed or withdrawn from the championship: the saved pass is no longer valid
      else if (e instanceof ApiError && e.status === 404) clearLocal();
    } finally {
      inFlight.current = false;
      setRefreshing(false);
    }
  }, [fetchProfile, clearLocal]);

  // Restore session on launch: show cached data immediately, then refresh
  useEffect(() => {
    const saved = store.get(TOKEN_KEY);
    /* eslint-disable react-hooks/set-state-in-effect -- storage is only readable in the browser, after the first render */
    if (!saved) {
      setStatus('signedOut');
      return;
    }
    tokenRef.current = saved;
    setToken(saved);
    try {
      const raw = store.get(CACHE_KEY);
      if (raw) {
        const { data, at } = JSON.parse(raw);
        setMe(data);
        setLastSyncedAt(at);
        lastSyncedRef.current = at;
      }
    } catch {
      // ignore bad cache
    }
    setStatus('signedIn');
    /* eslint-enable react-hooks/set-state-in-effect */
    refresh();
  }, [refresh]);

  // Refresh when the app comes back to the screen (if the saved copy is old) and now and then while open
  useEffect(() => {
    if (!token) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const at = lastSyncedRef.current;
      if (!at || Date.now() - at >= FOREGROUND_REFRESH_AFTER_MS) refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    // Signal back: refresh at once. Signal lost: say so at once (the saved pass stays on screen)
    window.addEventListener('online', refresh);
    const onOffline = () => setOffline(true);
    window.addEventListener('offline', onOffline);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, REFRESH_EVERY_MS);
    // A server push about the schedule (call room open, delay, re-draw) → refetch
    const off = onPush((d) => {
      if (d.kind && d.kind !== 'call-room-reminder' && !String(d.kind).startsWith('ped-')) refresh();
    });
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', onOffline);
      clearInterval(timer);
      off();
    };
  }, [token, refresh]);

  const login = useCallback(
    async (input: LoginInput) => {
      const res = await api<{ token: string }>('/athlete/login', { method: 'POST', body: input, retries: 1, timeoutMs: 25000 });
      store.set(TOKEN_KEY, res.token);
      tokenRef.current = res.token;
      setToken(res.token);
      await fetchProfile(res.token);
      setStatus('signedIn');
      registerPushToken(res.token);
    },
    [fetchProfile]
  );

  const logout = useCallback(async () => {
    const t = tokenRef.current;
    if (t) await unregisterPushToken(t);
    clearLocal();
  }, [clearLocal]);

  // Backup to the server's reminder push: the open page shows reminders itself too (same tag, so never twice)
  useLocalReminders(me?.schedule, status === 'signedIn' && typeof window !== 'undefined' && pushRegisteredHere());

  const value = useMemo(
    () => ({ status, me, lastSyncedAt, refreshing, offline, loginExpired, token, login, refresh, logout }),
    [status, me, lastSyncedAt, refreshing, offline, loginExpired, token, login, refresh, logout]
  );
  return <AthleteSessionContext.Provider value={value}>{children}</AthleteSessionContext.Provider>;
}

export function useAthleteSession(): Ctx {
  const ctx = useContext(AthleteSessionContext);
  if (!ctx) throw new Error('useAthleteSession must be used inside AthleteSessionProvider');
  return ctx;
}
