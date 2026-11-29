/**
 * Snapshot of every college's entry fee and money received (before the late-fine cutoff).
 * Run:  npx tsx scripts/fee-snapshot.ts <env-file> <report.json>
 * Stores one row per college in fee_snapshots and writes the full report as JSON.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [envFile, outFile] = process.argv.slice(2);
for (const line of readFileSync(envFile, 'utf8').split('\n')) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

// next/cache needs the Next.js runtime; outside it just run the loader uncached
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Module = require('node:module');
const origLoad = Module._load;
Module._load = function (request: string, ...rest: unknown[]) {
  if (request === 'next/cache') return { unstable_cache: (fn: unknown) => fn, revalidateTag: () => {}, revalidatePath: () => {} };
  return origLoad.call(this, request, ...rest);
};

async function main() {
  const { supabaseAdmin } = await import('../src/lib/supabase');
  const { calculateCollegeFees } = await import('../src/lib/payments');
  const { creditedAmount } = await import('../src/lib/payment-status');
  const { collegeDivision } = await import('../src/lib/college-regions');

  const { data: squads } = await supabaseAdmin
    .from('squads')
    .select('id, gender, ped_name, ped_phone, payment_status, college_id, colleges (id, code, name, district, region)');
  const byCollege = new Map<string, any[]>();
  for (const s of (squads || []) as any[]) byCollege.set(s.college_id, [...(byCollege.get(s.college_id) || []), s]);

  const rows: any[] = [];
  for (const [collegeId, sqs] of byCollege) {
    const col: any = Array.isArray(sqs[0].colleges) ? sqs[0].colleges[0] : sqs[0].colleges;
    const ids = sqs.map((s) => s.id);
    const { combined } = await calculateCollegeFees(ids[0]);
    const { data: ath } = await supabaseAdmin.from('profiles').select('squad_id').in('squad_id', ids);
    const count = (g: string) => (ath || []).filter((a: any) => sqs.find((s) => s.id === a.squad_id)?.gender === g).length;
    const { data: pays } = await supabaseAdmin.from('payments').select('status, amount_received, amount_submitted').in('squad_id', ids);
    const verified = (pays || []).reduce((t: number, p: any) => t + creditedAmount(p), 0);
    const pending = (pays || []).filter((p: any) => p.status === 'SUBMITTED').reduce((t: number, p: any) => t + Number(p.amount_submitted || 0), 0);
    const fee = combined.totalAmount - (combined.lateFine || 0);
    const row = {
      college_id: collegeId,
      college_code: col.code,
      men_athletes: count('men'),
      women_athletes: count('women'),
      entry_fee: fee,
      paid_verified: verified,
      paid_pending: pending,
      paid_total: verified + pending,
      fully_paid: fee > 0 && verified + pending >= fee,
      taken_at: new Date().toISOString(),
    };
    const { error } = await supabaseAdmin.from('fee_snapshots').upsert(row);
    if (error) throw new Error(error.message);
    const men = sqs.find((s) => s.gender === 'men'), women = sqs.find((s) => s.gender !== 'men');
    rows.push({
      ...row,
      name: col.name,
      district: col.district || '',
      division: collegeDivision(col.code, col.region) || 'Unassigned',
      payment_status: sqs.map((s) => s.payment_status).sort().join('/'),
      ped_men: [men?.ped_name, men?.ped_phone].filter(Boolean).join(' '),
      ped_women: [women?.ped_name, women?.ped_phone].filter(Boolean).join(' '),
    });
  }
  writeFileSync(outFile, JSON.stringify(rows));
  console.log('snapshot rows:', rows.length, 'with fee:', rows.filter((r) => r.entry_fee > 0).length, 'fully paid:', rows.filter((r) => r.fully_paid).length);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
