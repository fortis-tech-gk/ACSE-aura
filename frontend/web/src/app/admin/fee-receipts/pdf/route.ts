import { requireFinance } from '@/lib/auth-guard';
import { loadFeeReceipts } from '@/lib/fee-receipts';
import { buildFeeReceiptsPdf } from '@/lib/fee-receipt-pdf';

/**
 * Fee receipts PDF (Meet Admin / Finance desk).
 *   ?c=<college code>  one college      ?all=1  every college with verified payments
 *   ?list=1            JSON list of the colleges that have a receipt
 * A local dev server also accepts `Authorization: Bearer <service role key>` so the PDFs can be
 * saved in bulk from the command line (never in production).
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: Request) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const local = process.env.NODE_ENV === 'development' && key && req.headers.get('authorization') === `Bearer ${key}`;
  if (!local) await requireFinance();

  const url = new URL(req.url);
  const code = (url.searchParams.get('c') || '').trim().toUpperCase();
  if (url.searchParams.get('list') === '1') {
    const all = await loadFeeReceipts();
    return Response.json(all.map((r) => ({ code: r.code, name: r.name, received: r.received, totalFee: r.totalFee, balance: r.balance })));
  }
  const all = url.searchParams.get('all') === '1';
  if (!all && !code) return new Response('Give ?c=<college code> or ?all=1', { status: 400 });
  const receipts = await loadFeeReceipts(all ? undefined : [code]);
  if (!receipts.length) return new Response('No verified payment for that college.', { status: 404 });

  const bytes = await buildFeeReceiptsPdf(receipts);
  const name = all ? 'Fee-Receipts-All-Colleges.pdf' : `Fee-Receipt-${receipts[0].code.replace(/[^A-Za-z0-9_-]/g, '')}.pdf`;
  return new Response(Buffer.from(bytes), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' },
  });
}
