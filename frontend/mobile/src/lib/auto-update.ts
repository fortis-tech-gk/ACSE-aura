/**
 * Athletes app: apply OTA (EAS Update) updates right away instead of on the NEXT cold start.
 *
 * expo-updates alone (checkAutomatically ON_LOAD, fallbackToCacheTimeout 0) downloads an update at
 * start-up and only runs it the next time the app is fully restarted — athletes who just switch back
 * to the app never get it. Here we check at start-up and whenever the app comes back to the screen
 * (at most every 2 minutes), download, and restart into the new version.
 *
 * The restart waits while the athlete is typing a login or scanning (login / scan / PED login
 * screens); it happens on the next resume or screen change instead. Officials app: not used (a
 * restart mid-scan or mid-result would hurt), it keeps the manual "Check for updates" button.
 */
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useSegments } from 'expo-router';
import * as Updates from 'expo-updates';

const MIN_GAP_MS = 2 * 60 * 1000;
const BUSY_SCREENS = new Set(['login', 'scan']);

export function useAutoUpdate(enabled: boolean) {
  const segments = useSegments() as string[];
  const busy = BUSY_SCREENS.has(segments[0] || '') || (segments[0] === 'ped' && segments[1] === 'login');
  const busyRef = useRef(busy);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);
  const ready = useRef(false); // an update is downloaded and waits for a safe moment
  const running = useRef(false);
  const lastCheck = useRef(0);

  const active = enabled && Updates.isEnabled && !__DEV__ && !Updates.isEmergencyLaunch;

  useEffect(() => {
    if (!active) return;

    const applyIfReady = () => {
      if (ready.current && !busyRef.current) Updates.reloadAsync().catch(() => {});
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
      if (s === 'active') check();
    });
    return () => sub.remove();
  }, [active]);

  // Leaving the login / scan screen with an update waiting: restart now
  useEffect(() => {
    if (active && !busy && ready.current) Updates.reloadAsync().catch(() => {});
  }, [active, busy]);
}
