/**
 * Finish-order sheet for long races with no heats (5000m, 10000m, race walk, half marathon):
 * the referee writes the bib of each runner in the order they cross the line (position 1, 2, 3 …)
 * and types the time next to it. Pure helpers, so the rules can be tested without the screen.
 */
import { parseTime } from './heats';

export const MIN_ROWS = 10;
export const MORE_ROWS = 5;

export type SheetAthlete = { id: string; bib: string; name: string; unit: string };
export type RowStatus = 'FINISHED' | 'DNF' | 'DQ' | 'DNS';

export type RowCheck = {
  /** The athlete this bib belongs to in this race (null = empty or unknown bib) */
  athlete: SheetAthlete | null;
  /** Something the referee must look at (shown in red); the row still saves */
  warning: string | null;
};

export const cleanBib = (s: string) => s.replace(/[^0-9]/g, '').slice(0, 5);

/**
 * Checks one position: unknown bib, a bib already used higher up, an athlete who is not finishing
 * (DNF / DQ / DNS), and a time that is faster than the position above it.
 */
export function checkRow(
  index: number,
  bibs: string[],
  times: string[],
  byBib: Map<string, SheetAthlete>,
  statusOf: (id: string) => RowStatus
): RowCheck {
  const bib = bibs[index]?.trim();
  if (!bib) return { athlete: null, warning: null };
  const athlete = byBib.get(bib) ?? null;
  if (!athlete) return { athlete: null, warning: `Bib ${bib} is not in this race` };
  const dupAt = bibs.findIndex((b, i) => i !== index && b.trim() === bib);
  if (dupAt >= 0 && dupAt < index) return { athlete, warning: `Bib ${bib} is already on position ${dupAt + 1}` };
  const st = statusOf(athlete.id);
  if (st !== 'FINISHED') return { athlete, warning: `${athlete.name} is marked ${st}; take this row out of the order` };
  const t = parseTime(times[index] || '');
  if (t != null) {
    for (let j = index - 1; j >= 0; j--) {
      const tj = parseTime(times[j] || '');
      if (tj != null) {
        if (t < tj) return { athlete, warning: `Time is faster than position ${j + 1}; check the order or the time` };
        break;
      }
    }
  }
  return { athlete, warning: null };
}

/** How many rows to show: at least MIN_ROWS, and enough for every bib already typed */
export function rowCount(bibs: string[]): number {
  let last = -1;
  bibs.forEach((b, i) => {
    if (b.trim()) last = i;
  });
  return Math.max(MIN_ROWS, bibs.length, last + 1);
}
