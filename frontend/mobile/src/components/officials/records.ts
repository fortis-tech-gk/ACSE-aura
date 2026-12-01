/** VTU / Indian national record of an event, as sent by the server with each heat (kept apart from ScoreSheet to avoid an import cycle with printSheet) */
export type SheetRecord = { mark: string; holder: string | null; college: string | null; year: number | null };

/** "10.87 · Abhishek Pakhare, KLESCET, Belgaum (2014)" */
export function recordLine(r: SheetRecord | null | undefined): string {
  if (!r) return '';
  const who = [r.holder, r.college].filter(Boolean).join(', ');
  return `${r.mark}${who ? ` · ${who}` : ''}${r.year ? ` (${r.year})` : ''}`;
}
