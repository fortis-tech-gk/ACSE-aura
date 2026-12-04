/**
 * AURA Athletes on the website (/athlete): the same app as the Android / iOS build, for iPhones
 * without it. It talks to the same Express API as the app, through the /aura-api rewrite in
 * next.config.ts (so no CORS setup is needed on the API).
 */

/** Base path of the API, including the /api prefix (proxied to AURA_API_URL by next.config.ts) */
export const API_BASE_URL = '/aura-api';

/** Base path of the web app */
export const APP_BASE = '/athlete';

/** Reminder offsets before the call room time, in minutes (the server sends these as web push) */
export const REMINDER_OFFSETS_MIN = [30, 10, 5] as const;

export const MEET = {
  name: 'Dr. ACS-AURA 2026',
  subtitle: '28th VTU State Level Inter-Collegiate Athletic Meet',
  dates: '7–10 December 2026',
  venue: 'Dr. ACS College of Engineering, Bengaluru',
  timeZone: 'Asia/Kolkata',
};
