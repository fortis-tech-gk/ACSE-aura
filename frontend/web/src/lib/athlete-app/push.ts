/**
 * Web Push for AURA Athletes on the website — the website's stand-in for the app's Expo push and
 * on-phone reminders. The service worker (public/athlete-sw.js) shows what the server sends:
 * call room OPEN, schedule changes, PED alerts, and the call room reminders 30 / 10 / 5 min before
 * (the server sends those to web users, because a web page cannot schedule them itself).
 *
 * iPhone: Web Push works only once the page is added to the Home Screen (iOS 16.4+) and opened
 * from there. In Safari itself there is no push — the screens say so.
 */
import { api } from './api';
import { store } from './storage';

export const SW_URL = '/athlete-sw.js';
export const SW_SCOPE = '/athlete/';
const SUB_KEY = (path: string) => `@aura/web-push${path}`;

export type PushSupport = 'supported' | 'needs-home-screen' | 'unsupported';
export type PermissionState = 'granted' | 'denied' | 'undetermined';

export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** Opened from the Home Screen (or installed as an app) rather than in a browser tab */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
}

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported';
  const has = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIos() && !isStandalone()) return 'needs-home-screen';
  return has ? 'supported' : 'unsupported';
}

export function getNotificationPermission(): PermissionState {
  if (typeof Notification === 'undefined') return 'denied';
  return Notification.permission === 'granted' ? 'granted' : Notification.permission === 'denied' ? 'denied' : 'undetermined';
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE, updateViaCache: 'none' });
  } catch {
    return null;
  }
}

/**
 * Ask the service worker to save every screen for offline use (once per deploy), a few seconds
 * after the app has loaded so it never competes with what the athlete is opening. Skipped when the
 * phone asks to save data.
 */
export function warmOfflineCopy(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if ((navigator as any).connection?.saveData) return;
  setTimeout(async () => {
    try {
      const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
      (reg?.active || reg?.waiting || reg?.installing)?.postMessage({ type: 'warm', build: process.env.NEXT_PUBLIC_BUILD_ID || '' });
    } catch {
      // next app start
    }
  }, 6000);
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration(SW_SCOPE)) || (await registerServiceWorker());
}

let keyPromise: Promise<string | null> | null = null;
/** The server's public VAPID key (fetched once; null when web push is not set up on the server) */
export function vapidKey(): Promise<string | null> {
  if (!keyPromise) {
    keyPromise = api<{ publicKey: string | null }>('/athlete/web-push-key')
      .then((r) => r.publicKey || null)
      .catch(() => {
        keyPromise = null;
        return null;
      });
  }
  return keyPromise;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

async function currentSubscription(createIfMissing: boolean): Promise<PushSubscription | null> {
  const reg = await registration();
  if (!reg) return null;
  const existing = await reg.pushManager.getSubscription();
  if (existing || !createIfMissing) return existing;
  const key = await vapidKey();
  if (!key) throw new Error('Notifications are not set up on the AURA server yet. Please try again later.');
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
}

/**
 * Turn notifications on — call straight from a tap (iOS asks for permission only then).
 * `path`: '/athlete/push-token' (athlete login) or '/ped/push-token' (college PED login).
 */
export async function enablePush(authToken: string, path = '/athlete/push-token'): Promise<PermissionState> {
  if (pushSupport() !== 'supported') return 'denied';
  // Ask first, before any other await, so the browser still sees the tap
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'undetermined';
  const sub = await currentSubscription(true);
  if (!sub) throw new Error('This browser could not turn on notifications.');
  await api(path, { method: 'POST', token: authToken, body: { token: sub.toJSON(), platform: 'web' }, retries: 1 });
  store.set(SUB_KEY(path), JSON.stringify(sub.toJSON()));
  return 'granted';
}

/** Re-register this browser after login / refresh when notifications are already allowed (no prompt) */
export async function registerPushToken(authToken: string, path = '/athlete/push-token'): Promise<boolean> {
  try {
    if (pushSupport() !== 'supported' || getNotificationPermission() !== 'granted') return false;
    const sub = await currentSubscription(true);
    if (!sub) return false;
    await api(path, { method: 'POST', token: authToken, body: { token: sub.toJSON(), platform: 'web' }, retries: 1 });
    store.set(SUB_KEY(path), JSON.stringify(sub.toJSON()));
    return true;
  } catch {
    // Offline or not configured: retried on next refresh
    return false;
  }
}

/** This browser was registered for this login's notifications (no network needed to tell) */
export function pushRegisteredHere(path = '/athlete/push-token'): boolean {
  return !!store.get(SUB_KEY(path)) && getNotificationPermission() === 'granted';
}

/** Is this browser registered for this login's notifications? */
export async function isPushOn(path = '/athlete/push-token'): Promise<boolean> {
  try {
    if (pushSupport() !== 'supported' || getNotificationPermission() !== 'granted') return false;
    return !!(await currentSubscription(false)) && !!store.get(SUB_KEY(path));
  } catch {
    return false;
  }
}

/** Stop this login's notifications on this browser (logout or "Turn off") */
export async function unregisterPushToken(authToken: string, path = '/athlete/push-token'): Promise<void> {
  const saved = store.get(SUB_KEY(path));
  store.remove(SUB_KEY(path));
  try {
    if (saved) await api(path, { method: 'DELETE', token: authToken, body: { token: JSON.parse(saved) }, timeoutMs: 5000 });
  } catch {
    // best effort
  }
}

/**
 * Pushes that arrive while the app is open (the service worker posts them to the page), so the
 * screens can refetch — like the app's notification listeners. Returns the unsubscribe function.
 */
export function onPush(cb: (data: { kind?: string } & Record<string, unknown>) => void): () => void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return () => {};
  const handler = (e: MessageEvent) => {
    if (e.data?.type === 'aura-push') cb(e.data.data || {});
  };
  navigator.serviceWorker.addEventListener('message', handler);
  return () => navigator.serviceWorker.removeEventListener('message', handler);
}
