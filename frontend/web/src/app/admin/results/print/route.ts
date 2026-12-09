import { requireAdmin } from '@/lib/auth-guard';
import { loadResultSheets } from '@/lib/result-sheets-data';
import { renderResultSheets, type SheetFormat } from '@/lib/result-sheets';

export const dynamic = 'force-dynamic';

/**
 * Printable official result sheets of finished finals (Print / Save as PDF from the page).
 *   ?group=men|women|mixed   (men / women include the 4x400m Mixed Relay)
 *   ?format=full|top8|top3|top3d   (full = all finalists in lane order with rank; top8 = first 8 places in rank order; top3 = medal winners with photo;
 *                                   top3d = top3 + Chief Guest / Escorted by / Medal In-charge signature for the medal ceremony)
 *   ?event=100M-M            (optional: one event only)
 *   ?events=100M-M,LJ-W,...  (optional: these events, any gender, printed in the order given,
 *                             each on its own page; used by "Print selected" on /admin/result-downloads)
 */
export async function GET(request: Request) {
  await requireAdmin();
  const url = new URL(request.url);
  const g = url.searchParams.get('group');
  const group = g === 'women' || g === 'mixed' ? g : 'men';
  const f = url.searchParams.get('format');
  const format: SheetFormat = f === 'top3' || f === 'top3d' || f === 'top8' ? f : 'full';
  const event = (url.searchParams.get('event') || '').replace(/[^A-Za-z0-9-]/g, '') || undefined;

  const list = (url.searchParams.get('events') || '')
    .split(',')
    .map((c) => c.replace(/[^A-Za-z0-9-]/g, ''))
    .filter(Boolean)
    .slice(0, 200);

  let events;
  if (list.length) {
    const loaded = await loadResultSheets('all', undefined, list);
    const pos = new Map(list.map((c, i) => [c, i]));
    events = loaded.sort((a, b) => (pos.get(a.code) ?? 999) - (pos.get(b.code) ?? 999));
  } else {
    events = await loadResultSheets(group, event);
  }
  const html = renderResultSheets({
    format,
    events,
    keepOrder: list.length > 0,
    logos: { vtu: `${url.origin}/vtu.png`, acs: `${url.origin}/acsce-logo.png` },
    generatedAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }),
    toolbar: true,
  });
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
