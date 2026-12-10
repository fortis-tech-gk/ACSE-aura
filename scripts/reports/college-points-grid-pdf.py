#!/usr/bin/env python3
"""College x event points grid (PRODUCTION, read-only): one row per college, one column per event.
    python3 scripts/reports/college-points-grid-pdf.py
      -> docs/private/reports/college-points-grid-alphabetical.pdf  (colleges A-Z)
      -> docs/private/reports/college-points-grid-by-points.pdf     (colleges by Overall points)
      -> docs/private/reports/college-points-grid-{men,women}-{alphabetical,by-points}.pdf
         (Best Men's / Women's College: that division's events only, ranked by the division's points)
A3 landscape (division grids A4 landscape). Half Marathon counts for nothing (0097) and has no column. Mixed Relay counts for Overall only.
Totals are checked against get_championship_standings()."""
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
    x = float(x); return '' if x == 0 else (str(int(x)) if x == int(x) else f'{x:g}')

ORDER = {'track_sprint': 1, 'track_hurdles': 2, 'track_distance': 3, 'road': 4, 'field_horizontal_jump': 6, 'field_vertical_jump': 7, 'field_throw': 8, 'combined': 9, 'relay': 10}
events = js("select json_agg(e) from (select id, code, name, gender, category from events where upper(code) not in ('HM-M','HM-W')) e")
events.sort(key=lambda e: ({'men': 0, 'women': 1, 'mixed': 2}[e['gender']], ORDER.get(e['category'], 9), e['code']))
pts = js("""select json_agg(x) from (select tp.college_id, tp.event_id, tp.points::float pts, tp.place, s.gender squad_gender
  from team_points tp join squads s on s.id = tp.squad_id join events e on e.id = tp.event_id
  where upper(e.code) not in ('HM-M','HM-W')) x""") or []
st = js("select get_championship_standings()")
overall = {r['college_id']: r for r in st['combined']}
menS = {r['college_id']: float(r['total_points']) for r in st['mens']}
womenS = {r['college_id']: float(r['total_points']) for r in st['womens']}
DIV = {'men': {r['college_id']: r for r in st['mens']}, 'women': {r['college_id']: r for r in st['womens']}}
evg = {e['id']: e['gender'] for e in events}

cols = {}
for p in pts:
    c = cols.setdefault(p['college_id'], {'cells': {}, 'men': 0.0, 'women': 0.0, 'total': 0.0})
    c['cells'][p['event_id']] = c['cells'].get(p['event_id'], 0) + p['pts']
    c['total'] += p['pts']
    if evg[p['event_id']] != 'mixed':
        c['men' if p['squad_gender'] == 'men' else 'women'] += p['pts']
bad = []
for cid, c in cols.items():
    o = overall[cid]; c.update(id=cid, name=o['college_name'], code=o['college_code'], rank=o['rank'], medals=(o['golds'], o['silvers'], o['bronzes']))
    if abs(c['total'] - float(o['total_points'])) > .001 or abs(c['men'] - menS.get(cid, 0)) > .001 or abs(c['women'] - womenS.get(cid, 0)) > .001:
        bad.append(c['code'])
if bad: raise SystemExit('Totals differ from the standings: ' + ', '.join(bad))
cols = list(cols.values())

SHORT = lambda e: re.sub(r'\s*\((Men|Women)\)|\s+(Men|Women)$', '', e['name']).replace('Relay', '').replace('Mixed', 'Mixed').strip()
CSS = """
@page { size: A3 landscape; margin: 9mm; }
body { font-family: 'Segoe UI', Arial, sans-serif; color: #111; font-size: 11px; }
h1 { font-size: 16px; margin: 0; text-align: center; } .sub { text-align: center; font-size: 11px; margin: 2px 0 6px; }
table { border-collapse: collapse; width: 100%; table-layout: fixed; }
th, td { border: 1px solid #777; padding: 3.5px 1px; text-align: center; }
th.v { height: 112px; vertical-align: bottom; padding: 2px 0; }
th.v div { writing-mode: vertical-rl; transform: rotate(180deg); white-space: nowrap; margin: 0 auto; font-size: 9.5px; font-weight: 600; }
td.name { text-align: left; padding-left: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.grp th { font-size: 11px; } .men { background: #e6efff; } .women { background: #ffe9f1; } .mix { background: #eee6ff; } .tot { background: #e9f6e6; font-weight: bold; }
tr:nth-child(even) td { background-color: rgba(0,0,0,.03); } td.tot { background: #e9f6e6; }
td.b { border-left: 2px solid #222; } th.b { border-left: 2px solid #222; }
tfoot td { font-weight: bold; background: #f0f0f0; }
.note { font-size: 9.5px; margin-top: 5px; }
"""
def doc(title, ordered, note):
    gen = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).strftime('%d %b %Y, %I:%M %p IST')
    men = [e for e in events if e['gender'] == 'men']; women = [e for e in events if e['gender'] == 'women']; mix = [e for e in events if e['gender'] == 'mixed']
    h = [f"<!doctype html><html><head><meta charset='utf-8'><title>{E(title)}</title><style>{CSS}</style></head><body>",
         "<h1>28th VTU Inter-Collegiate State Level Athletic Meet 2026 — Dr. ACS-AURA 2026</h1>",
         f"<div class='sub'><b>{E(title)}</b> — {E(note)} · Generated {gen}</div>",
         "<table><colgroup><col style='width:22px'><col style='width:285px'><col style='width:64px'>" + "<col>" * len(events) + "<col style='width:34px'>" * 3 + "<col style='width:30px'></colgroup>",
         f"<thead><tr class='grp'><th colspan='3'></th><th class='men b' colspan='{len(men)}'>MEN</th><th class='women b' colspan='{len(women)}'>WOMEN</th>"
         f"<th class='mix b' colspan='{len(mix)}'>MIXED</th><th class='tot b' colspan='3'>POINTS</th><th></th></tr><tr><th>#</th><th>College</th><th>Code</th>"]
    first = {men[0]['id'], women[0]['id'], mix[0]['id']}
    for e in events:
        cls = {'men': 'men', 'women': 'women', 'mixed': 'mix'}[e['gender']]
        h.append(f"<th class='v {cls}{' b' if e['id'] in first else ''}'><div>{E(SHORT(e))}</div></th>")
    h.append("<th class='v tot b'><div>Men total</div></th><th class='v tot'><div>Women total</div></th><th class='v tot'><div>OVERALL</div></th><th class='v'><div>Overall rank</div></th></tr></thead><tbody>")
    for i, c in enumerate(ordered, 1):
        h.append(f"<tr><td>{i}</td><td class='name'>{E(c['name'])}</td><td>{E(c['code'])}</td>")
        for e in events:
            h.append(f"<td{' class=b' if e['id'] in first else ''}>{P(c['cells'].get(e['id'], 0))}</td>")
        h.append(f"<td class='tot b'>{P(c['men']) or 0}</td><td class='tot'>{P(c['women']) or 0}</td><td class='tot'>{P(c['total'])}</td><td>{c['rank']}</td></tr>")
    h.append("</tbody><tfoot><tr><td></td><td class='name'>Event total</td><td></td>")
    for e in events:
        h.append(f"<td{' class=b' if e['id'] in first else ''}>{P(sum(c['cells'].get(e['id'], 0) for c in ordered))}</td>")
    h.append(f"<td class='b'>{P(sum(c['men'] for c in ordered))}</td><td>{P(sum(c['women'] for c in ordered))}</td><td>{P(sum(c['total'] for c in ordered))}</td><td></td></tr></tfoot></table>")
    h.append("<div class='note'>Points: individual events, Decathlon and Heptathlon 1st 5 · 2nd 3 · 3rd 1; relays 1st 10 · 2nd 6 · 3rd 2. "
             "Blank = no points. The 4×400m Mixed Relay counts for the Overall total only. The 21 km Half Marathon does not count and has no column. "
             "Colleges without points are not listed.</div></body></html>")
    return ''.join(h)

def doc_div(div, title, ordered, note):
    gen = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).strftime('%d %b %Y, %I:%M %p IST')
    evs = [e for e in events if e['gender'] == div]; cls = 'men' if div == 'men' else 'women'; D = DIV[div]
    css = CSS.replace('A3 landscape', 'A4 landscape').replace('height: 112px', 'height: 96px').replace('padding: 3.5px 1px', 'padding: 2.4px 1px').replace('margin: 9mm', 'margin: 7mm')
    h = [f"<!doctype html><html><head><meta charset='utf-8'><title>{E(title)}</title><style>{css}</style></head><body>",
         "<h1>28th VTU Inter-Collegiate State Level Athletic Meet 2026 — Dr. ACS-AURA 2026</h1>",
         f"<div class='sub'><b>{E(title)}</b> — {E(note)} · Generated {gen}</div>",
         "<table><colgroup><col style='width:20px'><col style='width:275px'><col style='width:60px'>" + "<col>" * len(evs) + "<col style='width:40px'><col style='width:46px'><col style='width:30px'></colgroup>",
         f"<thead><tr class='grp'><th colspan='3'></th><th class='{cls} b' colspan='{len(evs)}'>{div.upper()}'S EVENTS</th><th class='tot b' colspan='3'></th></tr><tr><th>#</th><th>College</th><th>Code</th>"]
    for i, e in enumerate(evs):
        h.append(f"<th class='v {cls}{' b' if i == 0 else ''}'><div>{E(SHORT(e))}</div></th>")
    h.append(f"<th class='v tot b'><div>{div.title()} total</div></th><th class='v'><div>G / S / B</div></th><th class='v'><div>{div.title()}'s rank</div></th></tr></thead><tbody>")
    for i, c in enumerate(ordered, 1):
        d = D[c['id']]
        h.append(f"<tr><td>{i}</td><td class='name'>{E(c['name'])}</td><td>{E(c['code'])}</td>")
        for j, e in enumerate(evs):
            h.append(f"<td{' class=b' if j == 0 else ''}>{P(c['cells'].get(e['id'], 0))}</td>")
        h.append(f"<td class='tot b'>{P(c[div]) or 0}</td><td>{d['golds']}/{d['silvers']}/{d['bronzes']}</td><td>{d['rank']}</td></tr>")
    h.append("</tbody><tfoot><tr><td></td><td class='name'>Event total</td><td></td>")
    for j, e in enumerate(evs):
        h.append(f"<td{' class=b' if j == 0 else ''}>{P(sum(c['cells'].get(e['id'], 0) for c in ordered))}</td>")
    h.append(f"<td class='b'>{P(sum(c[div] for c in ordered))}</td><td></td><td></td></tr></tfoot></table>")
    h.append(f"<div class='note'>Best {div.title()}'s College: the {div}'s events only, relays included. Points: individual events, "
             f"{'Decathlon' if div == 'men' else 'Heptathlon'} 1st 5 · 2nd 3 · 3rd 1; relays 1st 10 · 2nd 6 · 3rd 2. Blank = no points. "
             "The 4×400m Mixed Relay and the 21 km Half Marathon do not count. Colleges without points in this division are not listed.</div></body></html>")
    return ''.join(h)

outdir = os.path.join(ROOT, 'docs/private/reports'); os.makedirs(outdir, exist_ok=True)
for name, title, ordered, note in [
    ('college-points-grid-alphabetical', 'College Points by Event — Alphabetical', sorted(cols, key=lambda c: c['name'].lower()), 'colleges in A–Z order'),
    ('college-points-grid-by-points', 'College Points by Event — By Points', sorted(cols, key=lambda c: c['rank']), 'colleges in order of Overall points'),
]:
    out = os.path.join(outdir, name + '.html'); open(out, 'w').write(doc(title, ordered, note))
    pdf = out[:-5] + '.pdf'
    subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu', f'--print-to-pdf={pdf}', '--no-pdf-header-footer', 'file://' + out], capture_output=True, timeout=180)
    print(pdf, os.path.getsize(pdf) if os.path.exists(pdf) else 'PDF FAILED')
print(len(cols), 'colleges,', len(events), 'event columns')
for div in ('men', 'women'):
    dc = [c for c in cols if c[div] > 0]
    for tag, label, ordered, note in [
        ('alphabetical', 'Alphabetical', sorted(dc, key=lambda c: c['name'].lower()), 'colleges in A–Z order'),
        ('by-points', 'By Points', sorted(dc, key=lambda c: DIV[div][c['id']]['rank']), f"colleges in order of {div.title()}'s points"),
    ]:
        out = os.path.join(outdir, f'college-points-grid-{div}-{tag}.html')
        open(out, 'w').write(doc_div(div, f"Best {div.title()}'s College — Points by Event — {label}", ordered, note))
        pdf = out[:-5] + '.pdf'
        subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu', f'--print-to-pdf={pdf}', '--no-pdf-header-footer', 'file://' + out], capture_output=True, timeout=180)
        print(pdf, os.path.getsize(pdf) if os.path.exists(pdf) else 'PDF FAILED', len(ordered), 'colleges')
