/**
 * Apply OTA (EAS Update) updates right away instead of on the NEXT cold start.
 *
 * expo-updates alone (checkAutomatically ON_LOAD, fallbackToCacheTimeout 0) downloads an update at
 * start-up and only runs it the next time the app is fully restarted — people who just switch back
 * to the app never get it. Here we check at start-up and whenever the app comes back to the screen
 * (at most every 2 minutes), download, and restart into the new version.
 *
 * Athletes app: restarts as soon as the update is in, except on the login / scan / PED login
 * screens (it restarts when they leave those).
 * Officials app (6 Dec): a restart mid-scan or mid-result would hurt, so it restarts only in the
 * first seconds after the app opens or comes back to the screen (before anyone scans), never on
 * the login, heat (result entry) or roll call screens; otherwise the update waits for the next
 * resume. Scans are safe either way: the offline queue is written to the phone before sending.
 */
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useSegments } from 'expo-router';
import * as Updates from 'expo-updates';

type Variant = 'athletes' | 'officials';

const MIN_GAP_MS = 2 * 60 * 1000;
/** Officials: how long after opening / resuming a restart is still allowed */
const OFFICIALS_WINDOW_MS = 15 * 1000;

function isBusy(variant: Variant, seg: string[]): boolean {
  if (variant === 'athletes') return seg[0] === 'login' || seg[0] === 'scan' || (seg[0] === 'ped' && seg[1] === 'login');
  return seg[0] !== 'officials' || ['login', 'heat', 'rollcall'].includes(seg[1] || '');
}

export function useAutoUpdate(variant: Variant) {
  const segments = useSegments() as string[];
  const busy = isBusy(variant, segments);
  const busyRef = useRef(busy);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);
  const ready = useRef(false); // an update is downloaded and waits for a safe moment
  const running = useRef(false);
  const lastCheck = useRef(0);
  const shownAt = useRef(0); // when the app was last opened / brought back (set on mount)

  const active = Updates.isEnabled && !__DEV__ && !Updates.isEmergencyLaunch;

  const safeNow = () => {
    if (busyRef.current) return false;
    if (variant === 'officials') return Date.now() - shownAt.current <= OFFICIALS_WINDOW_MS;
    return true;
  };

  useEffect(() => {
    if (!active) return;
    shownAt.current = Date.now();

    const applyIfReady = () => {
      if (ready.current && safeNow()) Updates.reloadAsync().catch(() => {});
    };

    const check = async () => {
      if (running.current) return;
      if (ready.current) return applyIfReady();
      if (Date.now() - lastCheck.current < MIN_GAP_MS) return;
      running.current = true;
      lastCheck.current = Date.now();
      try {
        const r = await Updates.checkForUpdateAsync();
        if (r.isAvailable) {
          const f = await Updates.fetchUpdateAsync();
          if (f.isNew) {
            ready.current = true;
            applyIfReady();
          }
        }
      } catch {
        /* offline / server busy: try again on the next resume */
      } finally {
        running.current = false;
      }
    };

    check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        shownAt.current = Date.now();
        check();
      }
    });
    return () => sub.remove();
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  // Athletes: leaving the login / scan screen with an update waiting restarts now
  useEffect(() => {
    if (active && variant === 'athletes' && !busy && ready.current) Updates.reloadAsync().catch(() => {});
  }, [active, busy, variant]);
}
