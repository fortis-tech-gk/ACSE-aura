// Copy of frontend/mobile/src/lib/meet-info.ts (AURA Athletes app) for the website version at /athlete — keep the two in sync.
/**
 * Meet information shown in the AURA Athletes app: the technical team, meet contacts, and the
 * rules / code of conduct. Source: docs/meet-reference/rules/Dr.ACS AURA 2026 VTU Athletic Meet Instructions.pdf
 * (the official instructions circulated to colleges).
 */

export type Contact = {
  role: string;
  name: string;
  /** 10-digit Indian mobile; empty = details not published yet */
  phone: string;
};

/** Report any problem with the app (login, pass, QR, schedule, results) to these people */
export const TECH_TEAM: Contact[] = [
  { role: 'Chief Technical Officer', name: 'Ganesh Angadi', phone: '9986094984' },
  // TODO: technical assistant's details to follow
  { role: 'Technical Assistant', name: '', phone: '' },
];

/** The person athletes should message first about app problems: the first tech contact with a number */
export const PRIMARY_TECH_CONTACT: Contact | null = TECH_TEAM.find((c) => !!c.phone) ?? null;

/** Committee heads from the instructions PDF ("VTU Athletics Meet 2026 Committee Heads") */
export const MEDICAL_CONTACT: Contact = { role: 'Medical / First Aid Committee', name: 'Dr. S. Kannan', phone: '9092426883' };
export const SECURITY_CONTACT: Contact = { role: 'Disciplinary & Security Committee', name: 'Dr. H S Siddesha', phone: '7259125170' };

export const MEET_CONTACTS: Contact[] = [
  { role: 'Organising Secretary', name: 'Mr. Devendra Naik', phone: '8088891143' },
  { role: 'Helpdesk Committee', name: 'Dr. Naveen H S', phone: '9964559313' },
  MEDICAL_CONTACT,
  SECURITY_CONTACT,
  { role: 'Accommodation & Hospitality', name: 'Dr. K Janani', phone: '9944803549' },
  { role: 'Accommodation & Hospitality', name: 'Dr. Subhashchandra Bose R', phone: '9840453574' },
  { role: 'Food & Refreshment Committee', name: 'Dr. Raveendra N', phone: '9886414320' },
  { role: 'Transportation Committee', name: 'Dr. T Ayyasamy', phone: '9791611212' },
];

export type RuleSection = { title: string; items: string[]; note?: string };

/** Version the text: bump it when the rules change so every athlete sees and accepts them again */
export const RULES_VERSION = 1;

export const RULES: RuleSection[] = [
  {
    title: 'Who can participate',
    items: [
      'Only a bonafide regular student, currently enrolled and pursuing a degree in a VTU affiliated, autonomous or constituent college (or School of Architecture) with a valid USN.',
      'Bring your college identity card, Aadhaar card and VTU registration details. A medical fitness certificate is needed for long distance events.',
      'Your college submits the eligibility proforma signed by the Principal and PED at the registration counter.',
    ],
  },
  {
    title: 'Competition rules',
    items: [
      'Competitions are conducted as per the rules of World Athletics (IAAF) and AIU.',
      'An athlete may take part in any two individual events and one relay (4x100m or 4x400m). The 4x400m Mixed Relay and the Half Marathon are common events.',
      'Not more than two athletes per individual event, and one relay team, per college.',
      '4x400m Mixed Relay: 2 men and 2 women from the same college, in the order Leg 1 – W, Leg 2 – M, Leg 3 – W, Leg 4 – M.',
      'Only one reserve per individual event. A reserve must also be registered for at least one event.',
      'An event is held only with at least four athletes from four different colleges (four teams for a relay).',
    ],
  },
  {
    title: 'Call room & reporting',
    items: [
      'Report to the call room 45 minutes before your event. This app reminds you of your call room time.',
      'Direct reporting to the technical officials on the ground is not allowed.',
      'Wear your allotted competition bib numbers on both the front and the back.',
    ],
  },
  {
    title: 'Dress code',
    items: [
      'Proper sportswear is mandatory. Transferable sportswear, casuals, jeans or bermudas are not permitted.',
      'Sports shoes are compulsory. Barefoot participation, sandals or chappals are not allowed.',
    ],
  },
  {
    title: 'ID card',
    items: [
      'The ID card given by the organisers must be worn at all times — at your events, at food counters and at the hostel — for all four days.',
      'Its QR code is scanned for registration, food, accommodation, the event schedule and the call room. The same QR is on your pass in this app.',
    ],
  },
  {
    title: 'Accommodation',
    items: [
      'Accommodation is provided to participants and accompanying officials. Follow every arrangement and instruction of the Organising Committee.',
      'Bring your own blanket, lock and keys.',
      'Do not carry valuables such as gold, expensive phones, cameras or large amounts of cash. The college is not responsible for any loss.',
      'Each team (Men and Women) pays a refundable caution deposit of ₹3,000 in cash. It is not refunded in case of damage or loss.',
      'No accommodation for participants from the Bangalore region.',
      'Keep the rooms and facilities clean and take care of them.',
    ],
  },
  {
    title: 'Code of conduct',
    items: [
      'Maintain strict discipline and decorum throughout the meet — on the ground, in the hostel and at the food counters.',
      'Smoking, alcohol and prohibited substances are strictly prohibited.',
      'Respect officials, volunteers and athletes from every college. Cooperate with the Organising Committee and follow all instructions.',
      'Any misconduct or violation of these guidelines may invite action by the Organising Committee, including disqualification.',
      'If you are registered but cannot attend, inform the Organising Committee in advance through your college PED.',
    ],
  },
  {
    title: 'Important',
    items: [
      'All teams must take part in the March-past with their college flag and uniform. Teams that do not take part will be disqualified from events.',
      'Teams must assemble on the ground 45 minutes before the inaugural function.',
      'The organisers may add, modify or remove rules and adjust the schedule as necessary.',
    ],
  },
];
