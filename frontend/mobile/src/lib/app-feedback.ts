/**
 * ACS AURA x Fortis app feedback (migration 0090) — questions and the "give your feedback" prompt.
 * The rating keys must match backend/src/utils/app-feedback.ts (and the website's copy,
 * frontend/web/src/lib/athlete-app/app-feedback.ts).
 *
 * Prompt: shown when the athlete / PED opens the app (start or back from the background) until
 * they have sent feedback. "Ask me later" waits 5 hours, "Don't ask again" stops it on this phone.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export type FeedbackRole = 'athlete' | 'ped';

export const FEEDBACK_QUESTIONS: Record<FeedbackRole, { key: string; label: string }[]> = {
  athlete: [
    { key: 'login', label: 'Logging in' },
    { key: 'pass', label: 'My Pass and QR code (food, call room, check-in)' },
    { key: 'events', label: 'My Events: heats, lanes and call room times' },
    { key: 'reminders', label: 'Call room reminders and notifications' },
    { key: 'results', label: 'Results and standings' },
    { key: 'stay', label: 'Stay and meals information' },
    { key: 'speed', label: 'Speed, and working on a weak network' },
  ],
  ped: [
    { key: 'login', label: 'Logging in as PED' },
    { key: 'callroom', label: 'Call room attendance of your athletes' },
    { key: 'reserves', label: 'Bringing in reserves' },
    { key: 'relays', label: 'Choosing relay runners' },
    { key: 'results', label: 'Results and standings' },
    { key: 'alerts', label: 'Call room and result alerts' },
    { key: 'speed', label: 'Speed, and working on a weak network' },
  ],
};

export const WOULD_USE = [
  { key: 'YES', label: 'Yes' },
  { key: 'MAYBE', label: 'Maybe' },
  { key: 'NO', label: 'No' },
] as const;

export type AppFeedback = {
  ratings: Record<string, number>;
  would_use: 'YES' | 'MAYBE' | 'NO' | null;
  liked: string | null;
  improve: string | null;
};

/** "Ask me later" waits this long */
export const SNOOZE_MS = 5 * 60 * 60 * 1000;

type PromptState = { submitted?: boolean; never?: boolean; snoozeUntil?: number };
const key = (role: FeedbackRole, id: string) => `@aura/feedback-prompt:${role}:${id}`;

export async function readPromptState(role: FeedbackRole, id: string): Promise<PromptState> {
  try {
    return JSON.parse((await AsyncStorage.getItem(key(role, id))) || '{}') || {};
  } catch {
    return {};
  }
}

export async function updatePromptState(role: FeedbackRole, id: string, patch: PromptState): Promise<void> {
  const cur = await readPromptState(role, id);
  await AsyncStorage.setItem(key(role, id), JSON.stringify({ ...cur, ...patch })).catch(() => {});
}
