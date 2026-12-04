/**
 * Small helpers of the AURA Athletes app, website versions: venue directions, phone / WhatsApp
 * links, confirm dialogs, rules acceptance, which events get reminders.
 */
import { useEffect, useState } from 'react';
import { RULES_VERSION } from './meet-info';
import { store } from './storage';
import type { ScheduleEntry } from './types';

// --- Venue ---------------------------------------------------------------------------------

/** Meet venue: Dr. A.C.S. College of Engineering, Kambipura (same pin as the website) */
export const VENUE = {
  name: 'Dr. A.C.S. College of Engineering',
  address: '#207, Kambipura, Mysore Road, Kengeri Hobli, Bengaluru 560074',
  lat: 12.8910233,
  lng: 77.4655618,
};

export const VENUE_DIRECTIONS_URL = `https://www.google.com/maps/dir/?api=1&destination=${VENUE.lat},${VENUE.lng}&travelmode=driving`;

export function openVenueDirections(): void {
  window.open(VENUE_DIRECTIONS_URL, '_blank', 'noopener');
}

// --- Phone ---------------------------------------------------------------------------------

/** Digits (and a leading +) only: "90924 26883" → "9092426883" */
function clean(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

export function telHref(phone: string): string {
  return `tel:${clean(phone)}`;
}

/** WhatsApp chat link for an Indian mobile number, with an optional pre-filled message */
export function whatsAppHref(phone: string, text?: string): string {
  let digits = clean(phone).replace(/^\+/, '');
  if (digits.length === 10) digits = `91${digits}`;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

// --- Dialogs -------------------------------------------------------------------------------

/** Yes/No question before an action that cannot be undone from the app */
export function confirmDialog(title: string, message: string): boolean {
  return window.confirm(`${title}\n\n${message}`);
}

export function notify(title: string, message: string): void {
  window.alert(`${title}\n\n${message}`);
}

// --- Rules ---------------------------------------------------------------------------------
// "I have read the rules" — asked once per login on this device. Logging out clears it, so the
// next athlete who logs in on the device sees the rules too. Bumping RULES_VERSION asks everyone again.

const RULES_KEY = `@aura/rules-accepted-v${RULES_VERSION}`;

export function hasAcceptedRules(): boolean {
  return store.get(RULES_KEY) === 'yes';
}

export function acceptRules(): void {
  store.set(RULES_KEY, 'yes');
}

export function clearRulesAccepted(): void {
  store.remove(RULES_KEY);
}

/** null until read from storage (after mount) */
export function useRulesAccepted(): boolean | null {
  const [accepted, setAccepted] = useState<boolean | null>(null);
  useEffect(() => {
    // Storage is only readable in the browser, after the first render
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAccepted(hasAcceptedRules());
  }, []);
  return accepted;
}

// --- Reminders -----------------------------------------------------------------------------

const FINISHED = new Set(['COMPLETED', 'OFFICIAL', 'IN_PROGRESS', 'ON_TRACK']);

/** Events that should get reminders: competing (not a reserve), not yet reported, not finished */
export function isRemindable(e: ScheduleEntry): boolean {
  return !!e.callRoomAt && e.kind !== 'reserve' && !e.isRelayReserve && !e.reported && !FINISHED.has(e.status);
}
