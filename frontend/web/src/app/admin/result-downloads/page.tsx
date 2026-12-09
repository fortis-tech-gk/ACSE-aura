import { requireAdmin } from '@/lib/auth-guard';
import { loadFinals } from '@/lib/result-downloads';
import AutoRefresh from '@/app/results/AutoRefresh';
import DownloadsClient from './DownloadsClient';

/**
 * Result sheet downloads: every final, with the official sheets one click away for each finished one:
 *   - Top 8            (first eight places in rank order)
 *   - Top 3 with photo (medal winners: bib, photo, name, USN, college, contact, performance)
 *   - Top 3 with details (the same, plus Chief Guest / Escorted by and the Medal In-charge signature)
 * Finals are listed in the order they were finished (toggle: newest first), and several can be
 * ticked and printed together (one event per page). All sheets open /admin/results/print, which
 * reads the live results, so a referee correction shows on the next download.
 * "Finished at" is explained in lib/result-downloads.ts.
 * The page refreshes itself every 15 seconds.
 */
export const dynamic = 'force-dynamic';

export default async function ResultDownloadsPage() {
  await requireAdmin();
  const { finals, error } = await loadFinals();

  return (
    <div style={{ maxWidth: 1100 }}>
      <AutoRefresh seconds={15} />
      <h1 style={{ margin: '0 0 0.3rem' }}>📥 Result Sheet Downloads</h1>
      <p style={{ color: '#475569', marginTop: 0 }}>
        A final appears as finished the moment its referee finishes it in the Officials app (this page refreshes every 15 seconds).
        Each button opens the sheet in a new tab: press <b>Print / Save as PDF</b> and pick &quot;Save as PDF&quot; (it prints A4 landscape).
        Tick several finals to print them together, one event per page. Sheets are built from the live results, so a correction shows on the next download.
      </p>
      {error && (
        <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', color: '#991b1b', borderRadius: 12, padding: '1rem 1.2rem', marginBottom: '0.8rem' }}>
          Could not load finals: {error}
        </div>
      )}
      <DownloadsClient finals={finals} />
    </div>
  );
}
