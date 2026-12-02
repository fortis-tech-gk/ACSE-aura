#!/usr/bin/env python3
"""Results book (PDF) from the STAGING database: team championship, best athletes, event-wise finals.
    python3 scripts/reports/staging-results-pdf.py          -> docs/private/reports/staging-results.pdf (+ .html)
Read-only. Everything on staging is fictional."""
import os, re, json, subprocess, html, datetime as dt
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
env = dict(re.findall(r'^([A-Z0-9_]+)=(.*)$', open(os.path.join(ROOT, 'frontend/web/.env.stag')).read(), re.M))
DB = env['SUPABASE_DB_URL'].strip('"\'')
def q(sql):
    r = subprocess.run(['psql', DB, '-q', '-At', '-v', 'ON_ERROR_STOP=1'], input=sql, text=True, capture_output=True)
    if r.returncode: raise SystemExit(r.stderr[-800:])
    return r.stdout.strip()
def js(sql): return json.loads(q(sql) or 'null')
E = lambda s: html.escape(str(s if s is not None else ''))
def tfmt(t):
    t = float(t); h, rem = divmod(t, 3600); m, s = divmod(rem, 60)
    return f'{int(h)}:{int(m):02d}:{s:05.2f}' if h else (f'{int(m)}:{s:05.2f}' if m else f'{s:.2f}')

st = js("select get_championship_standings()")
events = js("select json_agg(e order by e.gender, e.category, e.code) from (select id, code, name, gender, category from events) e")
ORDER = {'track_sprint': 1, 'track_hurdles': 2, 'track_distance': 3, 'road': 4, 'relay': 5, 'field_horizontal_jump': 6, 'field_vertical_jump': 7, 'field_throw': 8, 'combined': 9}
events.sort(key=lambda e: ({'men': 0, 'women': 1, 'mixed': 2}[e['gender']], ORDER.get(e['category'], 9), e['code']))
pts = js("select json_agg(json_build_object('event_id', event_id, 'profile_id', profile_id, 'squad_id', squad_id, 'place', place, 'points', points)) from team_points")
placed = {}
for p in pts: placed.setdefault(p['event_id'], []).append(p)

def event_rows(e):
    code, cat, eid = e['code'], e['category'], e['id']
    if cat == 'combined':
        h = q(f"select h.id from heats h where h.event_id='{eid}' and h.stage='FINAL' and h.status='COMPLETED' limit 1")
        if not h: return None, []
        s = js(f"select compute_combined_standings('{eid}')")
        rows = [(r.get('rank'), r.get('bid_number'), r.get('sslc_name'), r.get('college_code'), f"{r.get('total')} pts") for r in (s.get('standings') or []) if r.get('classified')]
        return 'Points', rows[:8]
    h = q(f"select h.id from heats h where h.event_id='{eid}' and h.stage='FINAL' and h.status='COMPLETED' limit 1")
    if not h: return None, []
    if cat.startswith('field'):
        s = js(f"select compute_field_standings('{h}')")
        rows = [(r['rank'], r.get('bid_number'), r['sslc_name'], r['college_code'], f"{float(r['best_mark']):.2f} m" if r.get('best_mark') is not None else 'NM') for r in s['standings'] if r.get('best_mark') is not None]
        return 'Mark', rows[:8]
    rel = js(f"""select json_agg(x order by x.t) from (
      select tr.time_seconds t, tr.status, p.sslc_name, p.bid_number, coalesce(c1.code, c2.code) code
      from heat_athletes ha left join track_results tr on tr.heat_athlete_id=ha.id
      left join profiles p on p.id=ha.profile_id left join squads s1 on s1.id=p.squad_id left join colleges c1 on c1.id=s1.college_id
      left join relay_teams rt on rt.id=ha.relay_team_id left join squads s2 on s2.id=rt.squad_id left join colleges c2 on c2.id=s2.college_id
      where ha.heat_id='{h}' and tr.status='FINISHED' and tr.time_seconds is not null) x""") or []
    rel.sort(key=lambda r: float(r['t']))
    return 'Time', [(i + 1, r['bid_number'] or '', r['sslc_name'] or 'Relay team', r['code'], tfmt(r['t'])) for i, r in enumerate(rel[:8])]

logo = 'file://' + os.path.join(ROOT, 'frontend/web/public/acsce-logo.png')
css = """@page{size:A4 portrait;margin:10mm}*{box-sizing:border-box}body{font:11px Arial,Helvetica,sans-serif;color:#111;margin:0}
.hdr{display:flex;align-items:center;gap:10px;border-bottom:3px double #111;padding-bottom:6px;margin-bottom:8px}.hdr img{width:56px;height:56px;object-fit:contain}
.hc{flex:1;text-align:center;line-height:1.3}.u{font-size:14px;font-weight:900}.m{font-size:12px;font-weight:800}.b{font-size:11px;font-weight:800;color:#9f1239}
.banner{text-align:center;font-size:14px;font-weight:900;letter-spacing:1px;border:2px solid #111;padding:5px;background:#f3f4f6;margin:6px 0}
h2{font-size:12px;margin:10px 0 4px;background:#0f172a;color:#fff;padding:4px 8px;break-after:avoid}
table{width:100%;border-collapse:collapse;margin-bottom:6px}th,td{border:1px solid #444;padding:3px 5px;text-align:left}th{background:#e5e7eb}
td.n,th.n{text-align:right}.ev{break-inside:avoid;margin-bottom:8px}.pb{break-after:page}.foot{font-size:9px;color:#555;text-align:center;margin-top:6px}
.g{background:#fef3c7}.s{background:#f3f4f6}.br{background:#ffedd5}"""
def header(title):
    return f"""<div class="hdr"><img src="{logo}"><div class="hc"><div class="u">VISVESVARAYA TECHNOLOGICAL UNIVERSITY, BELAGAVI</div>
<div class="m">28th VTU Inter-Collegiate State Level Athletic Meet 2026</div><div class="b">Dr. ACS-AURA 2026 &middot; Dr. ACS College of Engineering, Bengaluru</div></div></div><div class="banner">{E(title)}</div>"""
def table(head, rows, cls=None):
    out = '<table><tr>' + ''.join(f'<th class="{"n" if h[1] else ""}">{E(h[0])}</th>' for h in head) + '</tr>'
    for i, r in enumerate(rows):
        c = (cls[i] if cls else '')
        out += f'<tr class="{c}">' + ''.join(f'<td class="{"n" if head[j][1] else ""}">{E(v)}</td>' for j, v in enumerate(r)) + '</tr>'
    return out + '</table>'

body = []
body.append(header('OFFICIAL RESULTS — TEAM CHAMPIONSHIP and BEST ATHLETES'))
for title, key in (('Overall College Championship', 'combined'), ("Men's Championship", 'mens'), ("Women's Championship", 'womens')):
    rows = [(r['rank'], r['college_name'], r['college_code'], r['golds'], r['silvers'], r['bronzes'], f"{float(r['total_points']):g}") for r in (st.get(key) or [])[:10]]
    body.append(f'<h2>{title} (top 10)</h2>' + table([('Rank', 1), ('College', 0), ('Code', 0), ('Gold', 1), ('Silver', 1), ('Bronze', 1), ('Points', 1)], rows))
for title, key in (('Best Male Athlete', 'best_male_athletes'), ('Best Female Athlete', 'best_female_athletes')):
    rows = []
    for r in (st.get(key) or [])[:10]:
        ev = ' + '.join(f"{x['event'].replace(' (All-rounder Demo)', '').replace(' (Demo)', '')} {x['points']}" for x in (r.get('events') or []))
        rows.append((r['rank'], r['athlete_name'], r['college_code'], r.get('bid_number'), ev, r['total_points']))
    body.append(f'<h2>{title} (World Athletics scoring, sum of up to 3 finals)</h2>' + table([('Rank', 1), ('Athlete', 0), ('College', 0), ('Bib', 1), ('Events and points', 0), ('Total', 1)], rows))
body.append('<div class="pb"></div>')
body.append(header('EVENT-WISE RESULTS — FINALS'))
done = 0
for e in events:
    label, rows = event_rows(e)
    if not rows: continue
    done += 1
    cls = ['g' if r[0] == 1 else 's' if r[0] == 2 else 'br' if r[0] == 3 else '' for r in rows]
    body.append(f'<div class="ev"><h2>{E(e["name"])}</h2>' + table([('Pos', 1), ('Bib', 1), ('Athlete / Team', 0), ('College', 0), (label, 1)], rows, cls) + '</div>')
body.append(f'<div class="foot">{done} finals &middot; generated {dt.datetime.now().strftime("%d %b %Y %H:%M")} from the STAGING database (fictional demo data)</div>')
out = os.path.join(ROOT, 'docs/private/reports/staging-results.html')
os.makedirs(os.path.dirname(out), exist_ok=True)
open(out, 'w').write(f'<!doctype html><html><head><meta charset="utf-8"><title>Results</title><style>{css}</style></head><body>' + ''.join(body) + '</body></html>')
pdf = out.replace('.html', '.pdf')
subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu', '--allow-file-access-from-files', f'--print-to-pdf={pdf}', '--no-pdf-header-footer', 'file://' + out], capture_output=True, timeout=180)
print(done, 'events;', pdf, os.path.getsize(pdf) if os.path.exists(pdf) else 'PDF FAILED')
