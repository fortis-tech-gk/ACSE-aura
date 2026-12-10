#!/usr/bin/env python3
"""Points per event of each college (PRODUCTION, read-only), two PDFs:
    python3 scripts/reports/college-points-pdf.py
      -> docs/private/reports/college-points-alphabetical.pdf  (colleges A-Z)
      -> docs/private/reports/college-points-by-points.pdf     (colleges by Overall points)
Points = team_points (5-3-1 individual / combined, 10-6-2 relays). Half Marathon counts for nothing (0097)
and is left out. Mixed Relay counts for Overall only. Totals are checked against get_championship_standings()."""
import os, re, json, subprocess, html, urllib.parse, datetime as dt
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
url = re.search(r'^PROD_DB=(.*)$', open(os.path.join(ROOT, '.env.prod-db')).read(), re.M).group(1).strip().strip('"\'')
u = urllib.parse.urlparse(url)
m = re.search(r'db\.([a-z0-9]+)\.supabase', u.hostname or '')
ref = m.group(1) if m else u.username.split('.')[-1]
DB = f"postgresql://postgres.{ref}:{urllib.parse.quote(urllib.parse.unquote(u.password), safe='')}@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require"

def js(sql):
    r = subprocess.run(['psql', DB, '-q', '-At', '-v', 'ON_ERROR_STOP=1'], input=sql, text=True, capture_output=True)
    if r.returncode: raise SystemExit(r.stderr[-800:])
    return json.loads(r.stdout.strip() or 'null')
E = lambda s: html.escape(str(s if s is not None else ''))
def P(x):
    x = float(x); return str(int(x)) if x == int(x) else f'{x:g}'

rows = js("""
select json_agg(x) from (
  select c.id college_id, c.name college, c.code, e.code ev_code, e.name ev_name, e.gender ev_gender, e.category,
         tp.place, tp.points::float pts, s.gender squad_gender,
         coalesce(p.sslc_name, (select string_agg(rp.sslc_name, ', ' order by rm.leg_order nulls last, rp.sslc_name) from relay_members rm join profiles rp on rp.id = rm.profile_id where rm.relay_team_id = tp.relay_team_id and not coalesce(rm.is_reserve, false) and rm.leg_order is not null), c.code || ' relay team') who, p.bid_number bib
  from team_points tp
  join events e on e.id = tp.event_id
  join colleges c on c.id = tp.college_id
  join squads s on s.id = tp.squad_id
  left join profiles p on p.id = tp.profile_id
  left join relay_teams rt on rt.id = tp.relay_team_id
  where upper(e.code) not in ('HM-M', 'HM-W')
) x""") or []
st = js("select get_championship_standings()")
overall = {r['college_id']: r for r in st['combined']}
men = {r['college_id']: float(r['total_points']) for r in st['mens']}
women = {r['college_id']: float(r['total_points']) for r in st['womens']}

ORDER = {'track_sprint': 1, 'track_hurdles': 2, 'track_distance': 3, 'road': 4, 'field_horizontal_jump': 6, 'field_vertical_jump': 7, 'field_throw': 8, 'combined': 9, 'relay': 10}
cols = {}
for r in rows:
    c = cols.setdefault(r['college_id'], {'name': r['college'], 'code': r['code'], 'rows': []})
    c['rows'].append(r)
problems = []
for cid, c in cols.items():
    c['rows'].sort(key=lambda r: ({'men': 0, 'women': 1, 'mixed': 2}.get(r['ev_gender'], 3), ORDER.get(r['category'], 9), r['ev_code'], r['place']))
    mixed = lambda r: r['ev_code'].upper() == '4X400M-MIX'
    c['total'] = sum(r['pts'] for r in c['rows'])
    c['men'] = sum(r['pts'] for r in c['rows'] if r['squad_gender'] == 'men' and not mixed(r))
    c['women'] = sum(r['pts'] for r in c['rows'] if r['squad_gender'] == 'women' and not mixed(r))
    c['medals'] = [sum(1 for r in c['rows'] if r['place'] == k) for k in (1, 2, 3)]
    o = overall[cid]
    c['rank'] = o['rank']
    if abs(c['total'] - float(o['total_points'])) > 0.001 or abs(c['men'] - men.get(cid, 0)) > 0.001 or abs(c['women'] - women.get(cid, 0)) > 0.001:
        problems.append(f"{c['code']}: {c['total']}/{c['men']}/{c['women']} vs standings {o['total_points']}/{men.get(cid)}/{women.get(cid)}")
if problems: raise SystemExit('Totals differ from the standings:\n' + '\n'.join(problems))
cols = [c for c in cols.values() if c['total'] > 0 or c['rows']]

PLACE = {1: '1st', 2: '2nd', 3: '3rd'}
CSS = """
@page { size: A4; margin: 12mm 11mm; }
body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 10.5px; color: #111; }
h1 { font-size: 17px; margin: 0; text-align: center; } .sub { text-align: center; margin: 2px 0 8px; font-size: 11px; }
.rules { font-size: 9.5px; border: 1px solid #999; padding: 4px 6px; margin-bottom: 8px; }
table { width: 100%; border-collapse: collapse; } th, td { border: 1px solid #888; padding: 2px 5px; text-align: left; }
th { background: #e8e8e8; } td.n, th.n { text-align: right; } td.c, th.c { text-align: center; }
.summary { margin-bottom: 10px; } .summary td, .summary th { padding: 2px 4px; }
.college { break-inside: avoid; margin: 0 0 9px; }
.college h2 { font-size: 12.5px; margin: 0 0 2px; padding: 3px 5px; background: #222; color: #fff; display: flex; justify-content: space-between; }
tr.tot td { font-weight: bold; background: #f3f3f3; }
.pb { break-before: page; }
"""
def doc(title, ordered, note):
    gen = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).strftime('%d %b %Y, %I:%M %p IST')
    h = [f"<!doctype html><html><head><meta charset='utf-8'><title>{E(title)}</title><style>{CSS}</style></head><body>",
         "<h1>28th VTU Inter-Collegiate State Level Athletic Meet 2026 — Dr. ACS-AURA 2026</h1>",
         f"<div class='sub'><b>{E(title)}</b> — {E(note)}<br>Generated {gen}</div>",
         "<div class='rules'>Points: individual events, Decathlon and Heptathlon 1st 5 · 2nd 3 · 3rd 1; relays 1st 10 · 2nd 6 · 3rd 2. "
         "The 4×400m Mixed Relay counts for the Overall Championship only. The 21 km Half Marathon does not count for any championship and is not listed.</div>",
         "<table class='summary'><tr><th class='c'>#</th><th>College</th><th class='c'>Code</th><th class='c'>Overall rank</th><th class='n'>Men</th><th class='n'>Women</th><th class='n'>Overall points</th><th class='c'>G / S / B</th></tr>"]
    for i, c in enumerate(ordered, 1):
        h.append(f"<tr><td class='c'>{i}</td><td>{E(c['name'])}</td><td class='c'>{E(c['code'])}</td><td class='c'>{c['rank']}</td>"
                 f"<td class='n'>{P(c['men'])}</td><td class='n'>{P(c['women'])}</td><td class='n'><b>{P(c['total'])}</b></td><td class='c'>{' / '.join(map(str, c['medals']))}</td></tr>")
    h.append("</table><div class='pb'></div>")
    for i, c in enumerate(ordered, 1):
        h.append(f"<div class='college'><h2><span>{i}. {E(c['name'])} ({E(c['code'])})</span><span>Overall {P(c['total'])} pts · rank {c['rank']}</span></h2>"
                 "<table><tr><th style='width:34%'>Event</th><th class='c' style='width:7%'>Place</th><th>Athlete / Team</th><th class='c' style='width:7%'>Bib</th><th class='n' style='width:8%'>Points</th></tr>")
        for r in c['rows']:
            note2 = ' <i>(Overall only)</i>' if r['ev_code'].upper() == '4X400M-MIX' else ''
            h.append(f"<tr><td>{E(r['ev_name'])}{note2}</td><td class='c'>{PLACE.get(r['place'], r['place'])}</td><td>{E(r['who'])}</td>"
                     f"<td class='c'>{E(r['bib'] or '')}</td><td class='n'>{P(r['pts'])}</td></tr>")
        h.append(f"<tr class='tot'><td colspan='4'>Men {P(c['men'])} · Women {P(c['women'])} · Overall total</td><td class='n'>{P(c['total'])}</td></tr></table></div>")
    h.append("</body></html>")
    return ''.join(h)

outdir = os.path.join(ROOT, 'docs/private/reports'); os.makedirs(outdir, exist_ok=True)
alpha = sorted(cols, key=lambda c: c['name'].lower())
bypts = sorted(cols, key=lambda c: c['rank'])
for name, title, ordered, note in [
    ('college-points-alphabetical', 'College Points per Event — Alphabetical', alpha, 'colleges in A–Z order'),
    ('college-points-by-points', 'College Points per Event — By Points', bypts, 'colleges in order of Overall points'),
]:
    out = os.path.join(outdir, name + '.html'); open(out, 'w').write(doc(title, ordered, note))
    pdf = out[:-5] + '.pdf'
    subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu', f'--print-to-pdf={pdf}', '--no-pdf-header-footer', 'file://' + out], capture_output=True, timeout=180)
    print(pdf, os.path.getsize(pdf) if os.path.exists(pdf) else 'PDF FAILED')
print(len(cols), 'colleges with points,', len(rows), 'placings')
