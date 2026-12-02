/**
 * "I have read the rules" — asked once per login on this phone. Logging out clears it, so the
 * next athlete who logs in on the phone sees the rules too. Bumping RULES_VERSION asks everyone again.
 */
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RULES_VERSION } from './meet-info';

const KEY = `@aura/rules-accepted-v${RULES_VERSION}`;

/** Read once per app launch, so switching tabs does not wait on storage again */
let cached: boolean | null = null;

export async function hasAcceptedRules(): Promise<boolean> {
  if (cached !== null) return cached;
  try {
    cached = (await AsyncStorage.getItem(KEY)) === 'yes';
  } catch {
    cached = false;
  }
  return cached;
}

export async function acceptRules(): Promise<void> {
  cached = true;
  await AsyncStorage.setItem(KEY, 'yes').catch(() => {});
}

export async function clearRulesAccepted(): Promise<void> {
  cached = false;
  await AsyncStorage.removeItem(KEY).catch(() => {});
}

/** null while reading storage */
export function useRulesAccepted(): boolean | null {
  const [accepted, setAccepted] = useState<boolean | null>(cached);
  useEffect(() => {
    if (accepted !== null) return;
    let live = true;
    hasAcceptedRules().then((v) => {
      if (live) setAccepted(v);
    });
    return () => {
      live = false;
    };
  }, [accepted]);
  return accepted;
}
