#!/usr/bin/env python3
"""Top 10 Best Male / Female Athletes (PRODUCTION, read-only), one PDF:
    python3 scripts/reports/best-athletes-pdf.py  -> docs/private/reports/best-athletes-top10.pdf
Best Athlete = World Athletics scoring-table points of the athlete's best single final performance
(relays, Half Marathon, Decathlon, Heptathlon excluded; ties: second-best score, then name) — get_championship_standings()."""
import os, sys, json, subprocess, html, datetime as dt
sys.path.insert(0, os.path.dirname(__file__)); from _proddb import prod_db, ROOT
TOP = 10
r = subprocess.run(['psql', prod_db(), '-q', '-At', '-v', 'ON_ERROR_STOP=1'], input='select get_championship_standings()', text=True, capture_output=True)
if r.returncode: raise SystemExit(r.stderr[-800:])
st = json.loads(r.stdout)
E = lambda s: html.escape(str(s if s is not None else ''))
def mark(v, unit):
    if v is None: return ''
    v = float(v)
    if unit == 'seconds':
        h, rem = divmod(v, 3600); m, s = divmod(rem, 60)
        return f'{int(h)}:{int(m):02d}:{s:05.2f}' if h else (f'{int(m)}:{s:05.2f}' if m else f'{s:.2f} s')
    if unit in ('metres', 'meters'): return f'{v:.2f} m'
    return f'{v:g} {unit or ""}'.strip()
def medals(a):
    out = [f"{n}×{lbl}" for n, lbl in ((a['golds'], 'Gold'), (a['silvers'], 'Silver'), (a['bronzes'], 'Bronze')) if n]
    return ', '.join(out) or '—'

def table(title, lst):
    top = lst[:TOP]
    # an athlete just outside the top 10 on the same points (and same tie-break) is worth flagging
    tie = [a for a in lst[TOP:] if top and a['total_points'] == top[-1]['total_points']]
    h = [f"<h2>{E(title)}</h2><table><tr><th class='c'>Rank</th><th>Athlete</th><th class='c'>Bib</th><th>College</th>"
         "<th>Point event (best)</th><th class='c'>Performance</th><th class='n'>WA points</th><th>Other scored finals (tie-break)</th></tr>"]
    for a in top:
        others = '; '.join(f"{E(e['event'])} {mark(e['mark'], e['unit'])} = {e['points']}" for e in (a.get('events') or [])[1:]) or '—'
        h.append(f"<tr><td class='c rk'>{a['rank']}</td><td><b>{E(a['athlete_name'])}</b><div class='s'>{E(a['usn'])} · {medals(a)}</div></td>"
                 f"<td class='c'>{E(a['bid_number'])}</td><td>{E(a['college_name'])} <span class='s'>({E(a['college_code'])})</span></td>"
                 f"<td>{E(a['best_event'])}</td><td class='c'><b>{mark(a['best_mark'], a['best_mark_unit'])}</b></td>"
                 f"<td class='n pts'>{a['total_points']}</td><td class='s2'>{others}</td></tr>")
    h.append('</table>')
    if tie:
        h.append(f"<div class='warn'>Also on {top[-1]['total_points']} points just outside the top {TOP}: "
                 + ', '.join(f"{E(a['athlete_name'])} ({E(a['college_code'])}, rank {a['rank']})" for a in tie) + '. Order decided by second-best score, then name.</div>')
    return ''.join(h)

CSS = """
@page { size: A4 landscape; margin: 10mm 11mm; }
body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11px; color: #111; }
h1 { font-size: 17px; text-align: center; margin: 0; } .sub { text-align: center; font-size: 11.5px; margin: 3px 0 8px; }
h2 { font-size: 14px; margin: 10px 0 4px; padding: 4px 7px; background: #222; color: #fff; }
table { width: 100%; border-collapse: collapse; } th, td { border: 1px solid #888; padding: 4px 5px; text-align: left; vertical-align: middle; }
th { background: #e8e8e8; font-size: 10.5px; } .c { text-align: center; } .n { text-align: right; }
td.rk { font-size: 14px; font-weight: bold; } td.pts { font-size: 13px; font-weight: bold; }
.s { font-size: 9.5px; color: #444; } .s2 { font-size: 9.5px; }
.rules { font-size: 9.5px; border: 1px solid #999; padding: 4px 7px; } .warn { font-size: 10px; margin-top: 4px; color: #8a4b00; }
.pb { break-before: page; }
"""
gen = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).strftime('%d %b %Y, %I:%M %p IST')
doc = (f"<!doctype html><html><head><meta charset='utf-8'><title>Best Athletes — Top 10</title><style>{CSS}</style></head><body>"
       "<h1>28th VTU Inter-Collegiate State Level Athletic Meet 2026 — Dr. ACS-AURA 2026</h1>"
       f"<div class='sub'><b>Best Male and Female Athlete — Top {TOP}</b> · Generated {gen}</div>"
       "<div class='rules'>Points: World Athletics Scoring Tables (2025) points of the athlete's <b>best single performance in a final</b> "
       "(heats do not count). Relays, the 21 km Half Marathon, Decathlon and Heptathlon do not count. "
       "Ties: higher second-best score, then name.</div>"
       + table('Best Male Athlete — Top 10', st['best_male_athletes'])
       + "<div class='pb'></div>"
       + table('Best Female Athlete — Top 10', st['best_female_athletes'])
       + "</body></html>")
out = os.path.join(ROOT, 'docs/private/reports/best-athletes-top10.html'); open(out, 'w').write(doc)
pdf = out[:-5] + '.pdf'
subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu', f'--print-to-pdf={pdf}', '--no-pdf-header-footer', 'file://' + out], capture_output=True, timeout=180)
print(pdf, os.path.getsize(pdf) if os.path.exists(pdf) else 'PDF FAILED')
