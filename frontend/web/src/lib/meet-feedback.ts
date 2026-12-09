/**
 * Dr. ACS AURA 2026 meet feedback form (public page /feedback, table meet_feedback, migration 0090).
 * The form belongs to Fortis Softwares and Services (9 Dec 2026), not the college. Questions started from
 * the college's paper form (docs/Day-1/Jumps and javelin/feedback/DOC-20261208-WA0136.docx); the tech
 * team rows were added 9 Dec. Ratings are stored as JSON, so new keys need no migration.
 */
export const MEET_ROLES = [
  { key: 'ATHLETE', label: 'Athlete' },
  { key: 'TEAM_MANAGER', label: 'Team manager / Coach / Physical Education Director' },
  { key: 'OFFICIAL', label: 'Technical official / Judge' },
] as const;
export type MeetRole = (typeof MEET_ROLES)[number]['key'];

export const MEET_DAYS = [
  { day: 1, label: 'Day 1 – 7 Dec' },
  { day: 2, label: 'Day 2 – 8 Dec' },
  { day: 3, label: 'Day 3 – 9 Dec' },
  { day: 4, label: 'Day 4 – 10 Dec' },
] as const;

export const MEET_AREAS = [
  { key: 'registration', label: 'Registration and reporting desk' },
  { key: 'accreditation', label: 'Accreditation, ID cards and chest numbers' },
  { key: 'track', label: 'Track and field condition' },
  { key: 'warmup', label: 'Warm-up area and equipment' },
  { key: 'schedule', label: 'Event schedule and time-keeping' },
  { key: 'callroom', label: 'Call room and announcements' },
  { key: 'officiating', label: 'Officiating and fairness of judging' },
  { key: 'photofinish', label: 'Photo finish and timing accuracy' },
  { key: 'medals', label: 'Medal ceremonies' },
  { key: 'food', label: 'Food and drinking water' },
  { key: 'accommodation', label: 'Accommodation (if provided)' },
  { key: 'transport', label: 'Transport and parking' },
  { key: 'medical', label: 'Medical and physiotherapy support' },
  { key: 'restrooms', label: 'Restrooms and changing rooms' },
  { key: 'seating', label: 'Seating and shade for teams and spectators' },
  { key: 'stream', label: 'Live YouTube stream and LED screens' },
  { key: 'volunteers', label: 'Helpfulness of student volunteers' },
  { key: 'safety', label: 'Safety and security' },
  { key: 'software', label: 'Software: website, live results and AURA apps' },
  { key: 'initial_registration', label: 'Initial online registration of athletes' },
  { key: 'event_info', label: 'Additional information about the event (schedule, order of events, notices)' },
  { key: 'venue_location', label: 'Location link / directions to the venue' },
  { key: 'records_mqs', label: 'Meet records and MQS updates' },
  { key: 'tech_response', label: 'Response time of the tech team' },
  { key: 'tech_problem_solving', label: 'Problem solving by the tech team' },
  { key: 'tech_solved', label: 'How well the tech team solved your problems' },
  { key: 'overall', label: 'Overall organisation of the meet' },
] as const;

export const MEET_QUESTIONS = [
  { key: 'liked', label: 'What did you like most about the meet?' },
  { key: 'problem', label: 'What was the biggest problem you faced?' },
  { key: 'delays', label: 'Was any event delayed or a result disputed? Please give details.' },
  { key: 'thanks', label: 'Any volunteer or official you want to thank?' },
] as const;

export const SCALE = [
  { n: 5, label: 'Excellent' },
  { n: 4, label: 'Very good' },
  { n: 3, label: 'Good' },
  { n: 2, label: 'Fair' },
  { n: 1, label: 'Poor' },
] as const;

export type MeetFeedbackInput = {
  name: string;
  college: string;
  usn?: string;
  events?: string;
  contact?: string;
  role: MeetRole | '';
  days: number[];
  ratings: Record<string, number>;
  liked?: string;
  problem?: string;
  delays?: string;
  thanks?: string;
  /** honeypot: real people leave it empty */
  website?: string;
};
