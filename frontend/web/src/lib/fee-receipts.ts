import { supabaseAdmin } from '@/lib/supabase';
import { calculateCollegeFees, FEE_EXEMPT_COLLEGE_CODES } from '@/lib/payments';
import { creditedAmount } from '@/lib/payment-status';
import { fetchAllRows } from '@/lib/db-fetch-all';
import { collegeLine } from '@/lib/attendance-certificates';

/**
 * Fee receipts, one per college (Men's + Women's squads share one fee account): the entries billed
 * (calculateCollegeFees, same rules as the squad payment page) and the payments the Finance desk
 * verified (bank amount_received). Only colleges with verified money get a receipt.
 */

export interface ReceiptPayment {
  utr: string;
  date: string;
  amount: number;
}

export interface FeeReceipt {
  code: string;
  name: string;
  line: string;
  pedNames: string[];
  regularCount: number;
  hmCount: number;
  relays: { name: string; billedMembers: number; fee: number }[];
  lateFine: number;
  totalFee: number;
  payments: ReceiptPayment[];
  received: number;
  balance: number;
}

export async function loadFeeReceipts(codes?: string[]): Promise<FeeReceipt[]> {
  const [{ data: colleges, error }, payments] = await Promise.all([
    supabaseAdmin.from('colleges').select('id, code, name, district, squads(id, gender, ped_name)').order('name'),
    fetchAllRows<any>(() =>
      supabaseAdmin.from('payments').select('id, squad_id, status, utr_number, amount_received, amount_submitted, verified_at, created_at').order('id')
    ),
  ]);
  if (error) throw new Error(error.message);

  const bySquad = new Map<string, any[]>();
  for (const p of payments) {
    if (p.status !== 'VERIFIED') continue;
    const list = bySquad.get(p.squad_id) || [];
    list.push(p);
    bySquad.set(p.squad_id, list);
  }

  const want = codes?.map((c) => c.toUpperCase());
  const out: FeeReceipt[] = [];
  for (const c of (colleges || []) as any[]) {
    const code = String(c.code || '').toUpperCase();
    if (want && !want.includes(code)) continue;
    if (FEE_EXEMPT_COLLEGE_CODES.includes(code)) continue;
    const squads = [...(c.squads || [])].sort((a: any, b: any) => String(a.gender).localeCompare(String(b.gender)));
    if (!squads.length) continue;

    const pays = squads.flatMap((s: any) => bySquad.get(s.id) || []);
    const received = pays.reduce((sum: number, p: any) => sum + creditedAmount(p), 0);
    if (received <= 0) continue;

    const { combined } = await calculateCollegeFees(squads[0].id);
    const name = String(c.name || '').trim();
    out.push({
      code: c.code,
      name,
      line: collegeLine(name, c.district),
      pedNames: Array.from(new Set(squads.map((s: any) => String(s.ped_name || '').trim()).filter(Boolean))),
      regularCount: combined.regularEventsCount,
      hmCount: combined.hmCount,
      relays: combined.relayTeams.filter((t) => t.fee > 0).map((t) => ({ name: t.name, billedMembers: t.billedMembers, fee: t.fee })),
      lateFine: combined.lateFine || 0,
      totalFee: combined.totalAmount,
      payments: pays
        .map((p: any) => ({ utr: String(p.utr_number || ''), date: p.verified_at || p.created_at, amount: creditedAmount(p) }))
        .sort((a, b) => a.date.localeCompare(b.date)),
      received,
      balance: Math.max(0, combined.totalAmount - received),
    });
  }
  return out;
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function below100(n: number) {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ' ' + ONES[n % 10] : ''}`;
}
function below1000(n: number) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : '', r ? below100(r) : ''].filter(Boolean).join(' ');
}
/** Indian system: 1,23,450 → "One Lakh Twenty Three Thousand Four Hundred Fifty" */
export function rupeesInWords(amount: number): string {
  let n = Math.round(amount);
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  n %= 1e5;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(`${below1000(crore)} Crore`);
  if (lakh) parts.push(`${below100(lakh)} Lakh`);
  if (thousand) parts.push(`${below100(thousand)} Thousand`);
  if (n) parts.push(below1000(n));
  return parts.join(' ');
}
