'use client';
/**
 * College PED session (website version of the app's lib/ped-session.tsx, "Log in as PED").
 * One login for the whole college: the Men's or the Women's registration password opens both
 * squads; the PED switches between Men and Women inside the app. The token is kept under its own
 * key, separate from an athlete login.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError } from './api';
import { registerPushToken, unregisterPushToken } from './push';
import { store } from './storage';

const TOKEN_KEY = 'aura_ped_token';
const INFO_KEY = '@aura/ped-info';
const GENDER_KEY = '@aura/ped-gender';
export const PED_PUSH_PATH = '/ped/push-token';

export type Gender = 'men' | 'women';
export type PedInfo = { college: { id: string; name: string; code: string }; squads: { id: string; gender: Gender }[] };
type Status = 'loading' | 'signedOut' | 'signedIn';

type Ctx = {
  status: Status;
  token: string | null;
  info: PedInfo | null;
  gender: Gender;
  setGender: (g: Gender) => void;
  login: (collegeCode: string, passphrase: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Authenticated API call; a 401 signs the PED out */
  call: <T>(path: string, opts?: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown }) => Promise<T>;
};

const PedSessionContext = createContext<Ctx | null>(null);

export function PedSessionProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [token, setToken] = useState<string | null>(null);
  const [info, setInfo] = useState<PedInfo | null>(null);
  const [gender, setGenderState] = useState<Gender>('men');
  const tokenRef = useRef<string | null>(null);

  const clearLocal = useCallback(() => {
    tokenRef.current = null;
    setToken(null);
    setInfo(null);
    store.remove(TOKEN_KEY);
    store.remove(INFO_KEY);
    setStatus('signedOut');
  }, []);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- storage is only readable in the browser, after the first render */
    const saved = store.get(TOKEN_KEY);
    const g = store.get(GENDER_KEY);
    if (g === 'men' || g === 'women') setGenderState(g);
    if (!saved) {
      setStatus('signedOut');
      return;
    }
    tokenRef.current = saved;
    setToken(saved);
    try {
      const raw = store.get(INFO_KEY);
      if (raw) setInfo(JSON.parse(raw));
    } catch {
      // ignore
    }
    setStatus('signedIn');
    /* eslint-enable react-hooks/set-state-in-effect */
    registerPushToken(saved, PED_PUSH_PATH);
  }, []);

  const setGender = useCallback((g: Gender) => {
    setGenderState(g);
    store.set(GENDER_KEY, g);
  }, []);

  const login = useCallback(
    async (collegeCode: string, passphrase: string) => {
      const res = await api<PedInfo & { token: string }>('/auth/ped/login', { method: 'POST', body: { collegeCode, passphrase }, retries: 1, timeoutMs: 25000 });
      const next: PedInfo = { college: res.college, squads: res.squads };
      store.set(TOKEN_KEY, res.token);
      store.set(INFO_KEY, JSON.stringify(next));
      tokenRef.current = res.token;
      setToken(res.token);
      setInfo(next);
      // Open on a squad that exists (a college may have only a women's or men's squad)
      if (next.squads.length === 1) setGender(next.squads[0].gender);
      setStatus('signedIn');
      registerPushToken(res.token, PED_PUSH_PATH);
    },
    [setGender]
  );

  const logout = useCallback(async () => {
    const t = tokenRef.current;
    if (t) await unregisterPushToken(t, PED_PUSH_PATH);
    clearLocal();
  }, [clearLocal]);

  const call = useCallback(
    async <T,>(path: string, opts: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown } = {}): Promise<T> => {
      try {
        return await api<T>(path, { ...opts, token: tokenRef.current });
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403) && !e.offline) clearLocal();
        throw e;
      }
    },
    [clearLocal]
  );

  const value = useMemo(() => ({ status, token, info, gender, setGender, login, logout, call }), [status, token, info, gender, setGender, login, logout, call]);
  return <PedSessionContext.Provider value={value}>{children}</PedSessionContext.Provider>;
}

export function usePedSession(): Ctx {
  const ctx = useContext(PedSessionContext);
  if (!ctx) throw new Error('usePedSession must be used inside PedSessionProvider');
  return ctx;
}

// ---------------------------------------------------------------------------------------------
// API shapes (backend/src/routes/ped.routes.ts)
// ---------------------------------------------------------------------------------------------

export type PedAthleteRef = { id: string; name: string; bib: number | null };
export type PedEvent = {
  id: string;
  name: string;
  code: string;
  deadline: string | null;
  open: boolean;
  entries: PedAthleteRef[];
  reserves: (PedAthleteRef & { accredited: boolean; regulars: { id: string; name: string; open: boolean }[] })[];
};
export type PedRelayMember = PedAthleteRef & { gender: Gender | null; withdrawn: boolean; leg: number | null; isReserve: boolean };
export type PedRelay = { teamId: string; eventId: string; eventName: string; isMixed: boolean; deadline: string | null; open: boolean; members: PedRelayMember[] };
export type PedEntries = { events: PedEvent[]; relays: PedRelay[]; serverTime: string };

export type PedEntryState = 'REPORTED' | 'NOT_REPORTED' | 'DNS' | 'SCRATCHED' | 'DQ' | string;
export type PedHeatEntry = {
  heatAthleteId: string;
  lane: number | null;
  profileId: string | null;
  relayTeamId: string | null;
  name: string;
  bib: number | null;
  state: PedEntryState;
  mark?: string | null;
  place?: number | null;
  resultStatus?: string | null;
  /** All-results list only */
  collegeId?: string | null;
  collegeCode?: string | null;
};
/** Attendance card: a heat, or a first-round roll call (NOT_OPEN: before the roll call opens) */
export type PedUnit = {
  key: string;
  mode: 'HEAT' | 'ROLL_CALL' | 'NOT_OPEN';
  heatId: string | null;
  eventId: string;
  eventName: string;
  category: string;
  stage: string;
  heatNumber: number | null;
  status: string;
  startAt: string | null;
  callRoomAt: string | null;
  callRoomEstimated: boolean;
  sessionName: string | null;
  entries: PedHeatEntry[];
};
export type PedHeat = {
  heatId: string;
  eventId: string;
  eventName: string;
  category: string;
  stage: string;
  heatNumber: number | null;
  status: string;
  startAt: string | null;
  callRoomAt: string | null;
  callRoomEstimated: boolean;
  sessionName: string | null;
  /** All-results list only: 'men' | 'women' | 'mixed' */
  eventGender?: string | null;
  /** On the track / field now (results so far) */
  live?: boolean;
  entries: PedHeatEntry[];
};
