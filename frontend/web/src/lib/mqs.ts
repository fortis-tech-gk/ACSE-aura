/**
 * AIU Minimum Qualifying Standards for athletics, 2026-27 (docs/meet-reference/AIU_MQS_for_IUT_2026-27.pdf,
 * letter AIU/MQS/2026/10-13). Keyed by our event code. `fine` is the score below which AIU's
 * Rs. 3000 per athlete penalty applies. Times are h:mm:ss / m:ss.cc, jumps and throws metres,
 * combined events points. Same table on mobile in frontend/mobile/src/lib/officials/mqs.ts (keep both in sync).
 */
export type Mqs = { mqs: string; fine: string };

export const MQS: Record<string, Mqs> = {
  '100M-M': { mqs: '11.34', fine: '11.907' },
  '100M-W': { mqs: '12.29', fine: '12.9045' },
  '200M-M': { mqs: '21.97', fine: '23.0685' },
  '200M-W': { mqs: '25.50', fine: '26.775' },
  '400M-M': { mqs: '48.87', fine: '51.3135' },
  '400M-W': { mqs: '57.90', fine: '60.795' },
  '800M-M': { mqs: '2:00.83', fine: '2:06.8715' },
  '800M-W': { mqs: '2:20.83', fine: '2:27.8715' },
  '1500M-M': { mqs: '4:34.51', fine: '4:48.2355' },
  '1500M-W': { mqs: '4:47.13', fine: '5:01.4865' },
  '5000M-M': { mqs: '14:30.12', fine: '15:13.626' },
  '5000M-W': { mqs: '18:11.50', fine: '19:06.075' },
  '10000M-M': { mqs: '30:55.82', fine: '32:28.611' },
  '10000M-W': { mqs: '37:42.58', fine: '39:34.709' },
  'HM-M': { mqs: '1:10:29.80', fine: '1:14:21.29' },
  'HM-W': { mqs: '1:32:27', fine: '1:36:53.01' },
  '20KM-W-M': { mqs: '1:39:50.97', fine: '1:44:50.5185' },
  '20KM-W-W': { mqs: '1:54:50', fine: '2:00:13.5' },
  '110H-M': { mqs: '15.48', fine: '16.254' },
  '100H-W': { mqs: '15.87', fine: '16.6635' },
  '400H-M': { mqs: '54.11', fine: '56.8155' },
  '400H-W': { mqs: '1:05.95', fine: '1:09.2475' },
  'LJ-M': { mqs: '6.90 m', fine: '6.555 m' },
  'LJ-W': { mqs: '5.11 m', fine: '4.8545 m' },
  'TJ-M': { mqs: '14.48 m', fine: '13.756 m' },
  'TJ-W': { mqs: '11.51 m', fine: '10.9345 m' },
  'HJ-M': { mqs: '1.90 m', fine: '1.805 m' },
  'HJ-W': { mqs: '1.50 m', fine: '1.425 m' },
  'PV-M': { mqs: '4.00 m', fine: '3.80 m' },
  'PV-W': { mqs: '2.80 m', fine: '2.66 m' },
  'SP-M': { mqs: '15.64 m', fine: '14.858 m' },
  'SP-W': { mqs: '11.17 m', fine: '10.6115 m' },
  'DT-M': { mqs: '48.28 m', fine: '45.866 m' },
  'DT-W': { mqs: '40.43 m', fine: '38.4085 m' },
  'JT-M': { mqs: '58.01 m', fine: '55.1095 m' },
  'JT-W': { mqs: '35.01 m', fine: '33.2595 m' },
  'HT-M': { mqs: '54.12 m', fine: '51.414 m' },
  'HT-W': { mqs: '40.33 m', fine: '38.3135 m' },
  'DEC-M': { mqs: '5309 pts', fine: '5043.55 pts' },
  'HEP-W': { mqs: '3912 pts', fine: '3716.4 pts' },
  '4X100M-M': { mqs: '42.08', fine: '44.184' },
  '4X100M-W': { mqs: '50.95', fine: '53.4975' },
  '4X400M-M': { mqs: '3:19.54', fine: '3:29.517' },
  '4X400M-W': { mqs: '4:32.29', fine: '4:45.9045' },
  '4X400M-MIX': { mqs: '3:59.70', fine: '4:11.685' },
};

export function mqsFor(code: string | null | undefined): Mqs | null {
  return MQS[String(code || '').toUpperCase()] ?? null;
}
