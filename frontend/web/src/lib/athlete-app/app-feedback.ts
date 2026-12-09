/**
 * ACS AURA x Fortis app feedback (migration 0090) — website copy of the app's lib/app-feedback.ts.
 * Rating keys must match backend/src/utils/app-feedback.ts.
 * Prompt state lives in localStorage: sent / "Don't ask again" / "Ask me later" (5 hours).
 */
import { store } from './storage';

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

/**
 * Extra rows on /feedback-ped only (9 Dec 2026): registration, event information and the tech team.
 * Saved by the website (actions/ped-feedback-public.ts); the API and the app do not ask them.
 */
export const PED_SUPPORT_QUESTIONS: { key: string; label: string }[] = [
  { key: 'initial_registration', label: 'Initial online registration of athletes' },
  { key: 'event_info', label: 'Additional information about the event (schedule, order of events, notices)' },
  { key: 'venue_location', label: 'Location link / directions to the venue' },
  { key: 'records_mqs', label: 'Meet records and MQS updates' },
  { key: 'tech_response', label: 'Response time of the tech team' },
  { key: 'tech_problem_solving', label: 'Problem solving by the tech team' },
  { key: 'tech_solved', label: 'How well the tech team solved your problems' },
];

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

export const SNOOZE_MS = 5 * 60 * 60 * 1000;

type PromptState = { submitted?: boolean; never?: boolean; snoozeUntil?: number };
const key = (role: FeedbackRole, id: string) => `@aura/feedback-prompt:${role}:${id}`;

export function readPromptState(role: FeedbackRole, id: string): PromptState {
  try {
    return JSON.parse(store.get(key(role, id)) || '{}') || {};
  } catch {
    return {};
  }
}

export function updatePromptState(role: FeedbackRole, id: string, patch: PromptState): void {
  store.set(key(role, id), JSON.stringify({ ...readPromptState(role, id), ...patch }));
}
