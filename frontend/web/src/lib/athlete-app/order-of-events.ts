/**
 * Order of Events (docs/meet-reference/Order of Events.pdf) and the AIU Minimum Qualifying
 * Standards 2026-27 (docs/meet-reference/AIU_MQS_for_IUT_2026-27.pdf), as printed. Only obvious
 * typos are fixed (Discuss -> Discus, "7..30 am", times without am/pm, the 100 m final row whose
 * Round / Section columns were swapped).
 * The VTU and national records come from the API (/api/records) because they can change at the meet.
 *
 * Copied to the website: frontend/mobile/src/lib/order-of-events.ts (the original) — keep in sync.
 */

export type OoeRow =
  | { kind: 'event'; no: number; time: string; event: string; spec?: string; round: string; section: string; code: string | null }
  | { kind: 'break'; label: string };

export type OoeDay = { day: number; date: string; rows: OoeRow[]; medal: string[] };

/** Event number on the printed order -> event code in the meet database (without -M / -W) */
const BASE: Record<number, string> = {
  1: '100M', 2: '200M', 3: '400M', 4: '800M', 5: '1500M', 6: '5000M', 7: '10000M', 8: '110H', 9: '100H', 10: '400H',
  11: 'SP', 12: 'DT', 13: 'JT', 14: 'HT', 15: 'LJ', 16: 'HJ', 17: 'TJ', 18: 'PV', 19: '20KM-W', 20: '4X100M', 21: '4X400M',
  22: '4X400M-MIX', 23: 'HM', 24: 'DEC-M', 25: 'HEP-W',
};

export function eventCode(no: number, section: string): string | null {
  const base = BASE[no];
  if (!base) return null;
  if (no === 22 || no === 24 || no === 25) return base;
  const s = section.toLowerCase();
  if (s.startsWith('men')) return `${base}-M`;
  if (s.startsWith('women')) return `${base}-W`;
  return null;
}

const ev = (no: number, time: string, event: string, spec: string, round: string, section: string): OoeRow => ({
  kind: 'event',
  no,
  time,
  event,
  spec: spec || undefined,
  round,
  section,
  code: eventCode(no, section),
});
const brk = (label: string): OoeRow => ({ kind: 'break', label });

const MEDAL = ['Morning: 11.00 AM to 12 Noon', 'Evening: 4.30 PM to 5.30 PM'];

export const ORDER_OF_EVENTS: OoeDay[] = [
  {
    day: 1,
    date: 'Mon, 7 Dec 2026',
    medal: MEDAL,
    rows: [
      ev(7, '6.30 am', '10,000 mtr', '', 'Final', 'Men'),
      ev(7, '7.15 am', '10,000 mtr', '', 'Final', 'Women'),
      ev(16, '7.15 am', 'High Jump', '', 'Trial & Final', 'Women'),
      brk('10.00 am · Opening Ceremony (Inauguration)'),
      ev(4, '10.30 am', '800 mtrs', '', 'Heats', 'Men'),
      ev(4, '10.50 am', '800 mtr', '', 'Heats', 'Women'),
      ev(20, '11.15 am', '4 x 100 mtr relay', '', 'Heats', 'Men'),
      ev(13, '11.15 am', 'Javelin Throw (Football Ground)', '600 gm', 'Trial & Final', 'Women'),
      ev(20, '11.45 am', '4 x 100 mtr relay', '', 'Heats', 'Women'),
      ev(10, '12.30 pm', '400 mtr Hurdles', '0.914 mtr', 'Heats', 'Men'),
      ev(10, '12.45 pm', '400 mtr Hurdles', '0.762 mtr', 'Heats', 'Women'),
      brk('Lunch Break'),
      ev(13, '2.30 pm', 'Javelin Throw', '800 gm', 'Trials & Final', 'Men'),
      ev(16, '2.30 pm', 'High Jump', '', 'Trials & Final', 'Men'),
      ev(10, '2.45 pm', '400 mtrs Hurdles', '0.762 mtr', 'Final', 'Women'),
      ev(10, '2.55 pm', '400 mtr Hurdles', '0.914 mtr', 'Final', 'Men'),
      ev(20, '3.10 pm', '4 x 100 mtr relay', '', 'Semi-Final', 'Men'),
      ev(20, '3.25 pm', '4 x 100 mtr relay', '', 'Semi-Final', 'Women'),
      ev(4, '3.50 pm', '800 mtr', '', 'Final', 'Men'),
      ev(4, '4.05 pm', '800 mtr', '', 'Final', 'Women'),
      ev(20, '4.20 pm', '4 x 100 mtr relay', '', 'Final', 'Men'),
      ev(20, '4.40 pm', '4 x 100 mtr relay', '', 'Final', 'Women'),
    ],
  },
  {
    day: 2,
    date: 'Tue, 8 Dec 2026',
    medal: MEDAL,
    rows: [
      ev(19, '6.00 am', '20,000 mtr Walk Race', '', 'Final', 'Men'),
      ev(19, '6.00 am', '20,000 mtr Walk Race', '', 'Final', 'Women'),
      ev(3, '8.00 am', '400 mtr', '', 'Heats', 'Men'),
      ev(12, '8.00 am', 'Discus Throw', '2 KG', 'Trial & Final', 'Men'),
      ev(3, '8.30 am', '400 mtrs', '', 'Heats', 'Women'),
      ev(24, '8.50 am', '100 mtr', '', 'Decathlon – 1', 'Men'),
      ev(1, '9.00 am', '100 mtr', '', 'Heats', 'Women'),
      ev(1, '9.30 am', '100 mtr', '', 'Heats', 'Men'),
      ev(24, '9.45 am', 'Long jump', '', 'Decathlon – 2', 'Men'),
      ev(25, '10.00 am', '100 mtr Hurdles', '0.838 mtr', 'Heptathlon – 1', 'Women'),
      ev(9, '10.10 am', '100 mtr Hurdles', '0.838 mtr', 'Heats', 'Women'),
      ev(24, '11.00 am', 'Shot Put', '7.260 KG', 'Decathlon – 3', 'Men'),
      ev(25, '11.00 am', 'High Jump', '', 'Heptathlon – 2', 'Women'),
      ev(17, '11.15 am', 'Triple Jump', '', 'Trials & Finals', 'Women'),
      ev(1, '11.15 am', '100 mtr', '', 'Semi-Final', 'Men'),
      ev(1, '11.30 am', '100 mtr', '', 'Semi-Final', 'Women'),
      ev(9, '12.15 pm', '100 mtr Hurdles', '0.838 mtr', 'Semi-Final', 'Women'),
      ev(22, '12.30 pm', '4 x 400 mtr mixed relay', '', 'Heats', 'Mixed'),
      brk('Lunch Break'),
      ev(17, '2.30 pm', 'Triple Jump', '', 'Trials & Final', 'Men'),
      ev(12, '2.30 pm', 'Discus Throw', '1 KG', 'Trials & Final', 'Women'),
      ev(9, '2.30 pm', '100 mtr Hurdles', '', 'Final', 'Women'),
      ev(24, '2.30 pm', 'High Jump', '', 'Decathlon – 4', 'Men'),
      ev(22, '2.45 pm', '4 x 400 mtr mixed relay', '', 'Semifinal', 'Mixed'),
      ev(25, '3.15 pm', 'Shot Put', '4 KG', 'Heptathlon – 3', 'Women'),
      ev(1, '3.50 pm', '100 mtrs', '', 'Final', 'Men'),
      ev(1, '4.00 pm', '100 mtrs', '', 'Final', 'Women'),
      ev(6, '4.10 pm', '5000 mtrs', '', 'Final', 'Men'),
      ev(6, '4.40 pm', '5000 mtrs', '', 'Final', 'Women'),
      ev(25, '5.00 pm', '200 mtrs', '', 'Heptathlon – 4', 'Women'),
      ev(24, '5.20 pm', '400 mtr', '', 'Decathlon – 5', 'Men'),
      ev(22, '5.35 pm', '4 x 400 mtr mixed relay', '', 'Final', 'Mixed'),
    ],
  },
  {
    day: 3,
    date: 'Wed, 9 Dec 2026',
    medal: MEDAL,
    rows: [
      ev(23, '6.15 am', '21 km Half Marathon', '', 'Final', 'Men'),
      ev(23, '6.15 am', '21 km Half Marathon', '', 'Final', 'Women'),
      ev(24, '8.30 am', '110 mtr Hurdles', '', 'Decathlon – 6', 'Men'),
      ev(8, '8.45 am', '110 mtr Hurdles', '', 'Heats', 'Men'),
      ev(25, '9.00 am', 'Long Jump', '', 'Heptathlon – 5', 'Women'),
      ev(11, '9.00 am', 'Shot Put', '', 'Final', 'Women'),
      ev(5, '9.05 am', '1500 mtr', '', 'Heats', 'Men'),
      ev(5, '9.20 am', '1500 mtr', '', 'Heats', 'Women'),
      ev(8, '9.45 am', '110 mtr Hurdles', '', 'Semi-Final', 'Men'),
      ev(15, '10.00 am', 'Long Jump', '', 'Final', 'Women'),
      ev(3, '10.10 am', '400 mtr', '', 'Semi-Final', 'Men'),
      ev(24, '10.15 am', 'Discus Throw', '', 'Decathlon – 7', 'Men'),
      ev(3, '10.15 am', '400 mtr', '', 'Semi-Final', 'Women'),
      ev(25, '10.45 am', 'Javelin Throw', '', 'Heptathlon – 6', 'Women'),
      ev(24, '11.15 am', 'Pole Vault', '', 'Decathlon – 8', 'Men'),
      brk('Lunch Break'),
      ev(8, '2.30 pm', '110 mtr Hurdles', '', 'Final', 'Men'),
      ev(15, '2.45 pm', 'Long Jump', '', 'Final', 'Men'),
      ev(24, '3.00 pm', 'Javelin Throw', '', 'Decathlon – 9', 'Men'),
      ev(11, '3.30 pm', 'Shot Put', '', 'Final', 'Men'),
      ev(25, '4.00 pm', '800 mtr', '', 'Heptathlon – 7', 'Women'),
      ev(24, '4.30 pm', '1500 mtr', '', 'Decathlon – 10', 'Men'),
      ev(3, '4.40 pm', '400 mtr', '', 'Final', 'Men'),
      ev(3, '4.45 pm', '400 mtr', '', 'Final', 'Women'),
    ],
  },
  {
    day: 4,
    date: 'Thu, 10 Dec 2026',
    medal: [],
    rows: [
      ev(14, '7.00 am', 'Hammer Throw', '', 'Final', 'Men'),
      ev(18, '7.15 am', 'Pole Vault', '', 'Final', 'Men'),
      ev(2, '7.30 am', '200 mtr', '', 'Heats', 'Men'),
      ev(2, '8.00 am', '200 mtr', '', 'Heats', 'Women'),
      ev(5, '8.20 am', '1500 mtr', '', 'Final', 'Men'),
      ev(5, '8.30 am', '1500 mtr', '', 'Final', 'Women'),
      ev(18, '8.45 am', 'Pole Vault', '', 'Final', 'Women'),
      ev(14, '9.00 am', 'Hammer Throw', '', 'Final', 'Women'),
      ev(21, '9.15 am', '4 x 400 mtr relay', '', 'Heats', 'Men'),
      ev(21, '9.45 am', '4 x 400 mtr relay', '', 'Heats', 'Women'),
      ev(2, '10.30 am', '200 mtrs', '', 'Semi-Final', 'Men'),
      ev(2, '10.45 am', '200 mtrs', '', 'Semi-Final', 'Women'),
      ev(21, '11.00 am', '4 x 400 mtr relay', '', 'Semi-Final', 'Men'),
      ev(21, '11.15 am', '4 x 400 mtr relay', '', 'Semi-Final', 'Women'),
      brk('Valedictory Program'),
      ev(2, '2.30 pm', '200 mtrs', '', 'Final', 'Men'),
      ev(2, '2.45 pm', '200 mtrs', '', 'Final', 'Women'),
      ev(21, '3.00 pm', '4 x 400 mtr relay', '', 'Final', 'Men'),
      ev(21, '3.15 pm', '4 x 400 mtr relay', '', 'Final', 'Women'),
      brk('Medal Ceremony'),
    ],
  },
];

export const OOE_CALL_ROOM_NOTE = 'All the athletes are strictly informed to report in the call room 30 min prior to the respective event (90 min for field events) without fail.';

export const OOE_NOTES = [
  'Order of events and timings are subject to alteration.',
  'Heats may be reshuffled / recast.',
  'Athletes can take part in any two individual events and one relay event (4x100 / 4x400 mtrs relay). 4x400 mtrs mixed relay is a common event and any two men and women athletes of the team can take part (Leg 1 – W, Leg 2 – M, Leg 3 – W, Leg 4 – M).',
  'Athletes should report to the Call room 30 min before for the track events and 90 min before for the field events, from the time mentioned in the Order of Events.',
  'In the long distance race, the race will be stopped once the best 10 athletes complete the race; remaining runners will be asked to stop and vacate the track to save time.',
  'In 5000 mtr, 10000 mtr and walk race, if any athlete lags more than 1 lap, they will be asked to stop and vacate the track to save time and avoid overlapping confusions.',
  'Participation of all athletes and managers / coaches in the march past is compulsory and only those teams will be permitted to participate in the events.',
  'Mixed relay points count for the overall championship only. Half marathon points count for the overall and the men / women championship.',
];

/** Field rules from the printed Order of Events (page 6): bar progressions and take-off boards */
export type OoeFieldRule = { title: string; lines: string[] };
export const OOE_FIELD_RULES: OoeFieldRule[] = [
  {
    title: 'High Jump Men',
    lines: ['Practice heights 1.50 m and 1.70 m', 'Starting height 1.50 m', '1.50 m to 1.60 m: up 5 cm', '1.65 m to 1.73 m: up 3 cm', 'Above 1.73 m: up 2 cm'],
  },
  {
    title: 'High Jump Women',
    lines: ['Practice heights 1.20 m and 1.35 m', 'Starting height 1.20 m', '1.20 m to 1.25 m: up 5 cm', '1.25 m to 1.31 m: up 3 cm', 'Above 1.31 m: up 2 cm'],
  },
  {
    title: 'Pole Vault Men',
    lines: ['Practice heights 2.50 m and 3.00 m', 'Starting height 2.50 m', '2.50 m to 2.70 m: up 10 cm', 'Above 2.70 m: up 5 cm'],
  },
  {
    title: 'Pole Vault Women',
    lines: ['Practice heights 1.00 m and 1.30 m', 'Starting height 1.00 m', '1.00 m to 1.30 m: up 10 cm', 'Above 1.30 m: up 5 cm'],
  },
  {
    title: 'Take-off boards',
    lines: ['Triple Jump Men: 10.00 m', 'Triple Jump Women: 7.00 m', 'Long Jump Men & Women: 2.00 m'],
  },
];

/** AIU Minimum Qualifying Standard 2026-27 per event code, as printed (times m:ss, field in metres) */
export const MQS: Record<string, string> = {
  '100M-M': '11.34', '100M-W': '12.29',
  '200M-M': '21.97', '200M-W': '25.50',
  '400M-M': '48.87', '400M-W': '57.90',
  '800M-M': '2:00.83', '800M-W': '2:20.83',
  '1500M-M': '4:34.51', '1500M-W': '4:47.13',
  '5000M-M': '14:30.12', '5000M-W': '18:11.50',
  '10000M-M': '30:55.82', '10000M-W': '37:42.58',
  'HM-M': '1:10:29.80', 'HM-W': '1:32:27',
  '20KM-W-M': '1:39:50.97', '20KM-W-W': '1:54:50',
  '110H-M': '15.48', '100H-W': '15.87',
  '400H-M': '54.11', '400H-W': '1:05.95',
  'LJ-M': '6.90 m', 'LJ-W': '5.11 m',
  'TJ-M': '14.48 m', 'TJ-W': '11.51 m',
  'HJ-M': '1.90 m', 'HJ-W': '1.50 m',
  'PV-M': '4.00 m', 'PV-W': '2.80 m',
  'SP-M': '15.64 m', 'SP-W': '11.17 m',
  'DT-M': '48.28 m', 'DT-W': '40.43 m',
  'JT-M': '58.01 m', 'JT-W': '35.01 m',
  'HT-M': '54.12 m', 'HT-W': '40.33 m',
  'DEC-M': '5309 pts', 'HEP-W': '3912 pts',
  '4X100M-M': '42.08', '4X100M-W': '50.95',
  '4X400M-M': '3:19.54', '4X400M-W': '4:32.29',
  '4X400M-MIX': '3:59.70',
};

/** Every event of the meet for the Records list, in the order of the printed event codes */
export const RECORD_EVENTS: { group: 'Men' | 'Women' | 'Mixed'; code: string; name: string }[] = [
  ...(['Men', 'Women'] as const).flatMap((g) => {
    const x = g === 'Men' ? 'M' : 'W';
    const list: [string, string][] = [
      ['100M', '100 m'], ['200M', '200 m'], ['400M', '400 m'], ['800M', '800 m'], ['1500M', '1500 m'], ['5000M', '5000 m'], ['10000M', '10000 m'],
      g === 'Men' ? ['110H', '110 m Hurdles'] : ['100H', '100 m Hurdles'],
      ['400H', '400 m Hurdles'], ['SP', 'Shot Put'], ['DT', 'Discus Throw'], ['JT', 'Javelin Throw'], ['HT', 'Hammer Throw'],
      ['LJ', 'Long Jump'], ['HJ', 'High Jump'], ['TJ', 'Triple Jump'], ['PV', 'Pole Vault'], ['20KM-W', '20 km Walk'],
      ['4X100M', '4 x 100 m Relay'], ['4X400M', '4 x 400 m Relay'], ['HM', '21 km Half Marathon'],
      g === 'Men' ? ['DEC', 'Decathlon'] : ['HEP', 'Heptathlon'],
    ];
    return list.map(([c, n]) => ({ group: g, code: `${c}-${x}`, name: `${n} ${g}` }));
  }),
  { group: 'Mixed', code: '4X400M-MIX', name: '4 x 400 m Mixed Relay' },
];

export const recordEventName = (code: string) => RECORD_EVENTS.find((e) => e.code === code)?.name || code;

/** /api/records */
export type RecordLine = { mark: string; holder: string | null; college: string | null; year: number | null };
export type RecordsResponse = { records: Record<string, { vtu?: RecordLine; national?: RecordLine }> };

export const recordHolder = (r: RecordLine) => [r.holder, r.college ? `(${r.college})` : '', r.year ? String(r.year) : ''].filter(Boolean).join(' ');
