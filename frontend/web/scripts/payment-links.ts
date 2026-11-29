/**
 * Long-lived (10 year) signed links for every payment receipt, plus UTR / amounts per college.
 * Run:  npx tsx scripts/payment-links.ts <env-file> <out.json>
 * The payment-proofs bucket stays PRIVATE; each link is an unguessable signed URL.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [envFile, outFile] = process.argv.slice(2);
for (const line of readFileSync(envFile, 'utf8').split('\n')) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
const TEN_YEARS = 10 * 365 * 24 * 3600;

async function main() {
  const { supabaseAdmin } = await import('../src/lib/supabase');
  const { data: pays, error } = await supabaseAdmin
    .from('payments')
    .select('id, utr_number, amount_submitted, amount_received, status, created_at, verified_at, screenshot_url, squads (squad_code, colleges (code, name))')
    .order('created_at');
  if (error) throw new Error(error.message);
  const out: any[] = [];
  for (const p of (pays || []) as any[]) {
    const sq = Array.isArray(p.squads) ? p.squads[0] : p.squads;
    const col = Array.isArray(sq?.colleges) ? sq.colleges[0] : sq?.colleges;
    const m = String(p.screenshot_url || '').match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/payment-proofs\/([^?#]+)/);
    let link = '';
    if (m) {
      const { data } = await supabaseAdmin.storage.from('payment-proofs').createSignedUrl(decodeURIComponent(m[1]), TEN_YEARS);
      link = data?.signedUrl || '';
    }
    out.push({ college_code: col?.code || '', college: col?.name || '', squad: sq?.squad_code || '', utr: p.utr_number, submitted: p.amount_submitted, received: p.amount_received, status: p.status, date: p.created_at, link });
  }
  writeFileSync(outFile, JSON.stringify(out));
  console.log('payments:', out.length, 'with link:', out.filter((o) => o.link).length);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
