'use client';
/**
 * Weak-network helpers for AURA Athletes on the website:
 *  - usePhotoSrc: the pass photo saved on the device (like the app's photo-cache), so the ID card
 *    shows the photo with no signal. The photo link changes on every refresh (signed URL), so it
 *    is saved under the file's path.
 *  - useLocalReminders: call room reminders shown by the page itself while it is open — a backup
 *    for the server's push when the venue network delays it. They use the same notification tag
 *    as the server's reminder (event + minutes), so the phone shows one, never two.
 */
import { useEffect, useState } from 'react';
import { REMINDER_OFFSETS_MIN } from './config';
import { fmtTime, stageLabel } from './format';
import { isRemindable } from './misc';
import { getNotificationPermission, SW_SCOPE } from './push';
import { store } from './storage';
import type { ScheduleEntry } from './types';

const PHOTO_KEY = '@aura/photo';
const MAX_PHOTO_CHARS = 600_000;

function photoId(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

export function clearSavedPhoto(): void {
  store.remove(PHOTO_KEY);
}

/** The saved copy of the photo when there is one, otherwise the live link (and save it for next time) */
export function usePhotoSrc(url: string | null | undefined): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!url) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- storage is only readable in the browser
      setSrc(null);
      return;
    }
    const id = photoId(url);
    let saved: { id: string; data: string } | null = null;
    try {
      saved = JSON.parse(store.get(PHOTO_KEY) || 'null');
    } catch {
      saved = null;
    }
    if (saved?.id === id) {
      setSrc(saved.data);
      return;
    }
    setSrc(url);
    let live = true;
    (async () => {
      try {
        const blob = await (await fetch(url)).blob();
        if (!blob.type.startsWith('image/')) return;
        const data = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result));
          r.onerror = reject;
          r.readAsDataURL(blob);
        });
        if (data.length <= MAX_PHOTO_CHARS) store.set(PHOTO_KEY, JSON.stringify({ id, data }));
        if (live) setSrc(data);
      } catch {
        // no network or the storage refuses it: the live link still shows
      }
    })();
    return () => {
      live = false;
    };
  }, [url]);
  return src;
}

/** Same title / text as the server's reminder (backend/src/utils/athlete-web-reminders.ts) */
function reminderText(e: ScheduleEntry, mins: number) {
  const detail = [stageLabel(e.stage), e.heatNumber ? `Heat ${e.heatNumber}` : '', e.lane ? `Lane ${e.lane}` : '', e.relayLeg ? `Leg ${e.relayLeg}` : '']
    .filter(Boolean)
    .join(' · ');
  return {
    title: `${e.eventName} — call room in ${mins} min`,
    body: `${detail ? `${detail}. ` : ''}Report to the Call Room by ${fmtTime(e.callRoomAt)}${e.callRoomEstimated ? ' (approx.)' : ''}. Carry your ID card.`,
  };
}

/** Longest a page timer is set ahead (the schedule is refetched well before that anyway) */
const HORIZON_MS = 12 * 60 * 60 * 1000;

export function useLocalReminders(schedule: ScheduleEntry[] | undefined, enabled: boolean): void {
  useEffect(() => {
    if (!enabled || !schedule?.length || typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator) || getNotificationPermission() !== 'granted') return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const now = Date.now();
    for (const e of schedule) {
      if (!isRemindable(e)) continue;
      const callRoom = new Date(e.callRoomAt!).getTime();
      for (const offset of REMINDER_OFFSETS_MIN) {
        const wait = callRoom - offset * 60000 - now;
        if (wait <= 15000 || wait > HORIZON_MS) continue;
        timers.push(
          setTimeout(async () => {
            try {
              const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
              if (!reg) return;
              const { title, body } = reminderText(e, offset);
              await reg.showNotification(title, {
                body,
                tag: `reminder-${e.eventId}-${offset}`,
                icon: '/aura-athletes/icon-192.png',
                badge: '/aura-athletes/icon-192.png',
                data: { kind: 'call-room-reminder', eventId: e.eventId, offset, url: '/athlete/events' },
              });
            } catch {
              // the server's push is the main path; this is only a backup
            }
          }, wait)
        );
      }
    }
    return () => timers.forEach(clearTimeout);
  }, [schedule, enabled]);
}
