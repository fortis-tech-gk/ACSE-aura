#!/usr/bin/env python3
"""College championship standings by points (PRODUCTION, read-only):
    python3 scripts/reports/championship-standings.py
      -> docs/private/reports/championship-standings.pdf   (Overall, Best Men's College, Best Women's College; one page each)
      -> docs/private/reports/championship-standings.xlsx  (same three tables, one sheet each)
Order and points = get_championship_standings() (ties: golds, silvers, bronzes, then name). Colleges with 0 points are left out."""
import os, sys, json, subprocess, html, datetime as dt
sys.path.insert(0, os.path.dirname(__file__)); from _proddb import prod_db, ROOT
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
r = subprocess.run(['psql', prod_db(), '-q', '-At', '-v', 'ON_ERROR_STOP=1'], input='select get_championship_standings()', text=True, capture_output=True)
if r.returncode: raise SystemExit(r.stderr[-800:])
st = json.loads(r.stdout)
E = lambda s: html.escape(str(s if s is not None else ''))
P = lambda x: (lambda v: str(int(v)) if v == int(v) else f'{v:g}')(float(x))
SECTIONS = [
    ('Overall', 'Overall Championship', st['combined'],
     'Every event: individual events, Decathlon and Heptathlon 1st 5 · 2nd 3 · 3rd 1; relays (4×400m Mixed Relay included) 1st 10 · 2nd 6 · 3rd 2. The 21 km Half Marathon does not count.'),
    ('Men', "Best Men's College", st['mens'],
     "Men's events only: individual events and Decathlon 1st 5 · 2nd 3 · 3rd 1; 4×100m and 4×400m relays 1st 10 · 2nd 6 · 3rd 2. The Mixed Relay and the Half Marathon do not count."),
    ('Women', "Best Women's College", st['womens'],
     "Women's events only: individual events and Heptathlon 1st 5 · 2nd 3 · 3rd 1; 4×100m and 4×400m relays 1st 10 · 2nd 6 · 3rd 2. The Mixed Relay and the Half Marathon do not count."),
]
rows_of = lambda lst: [x for x in lst if float(x['total_points']) > 0]
# rank as the standings give it; equal points AND equal medals would be a true tie
gen = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).strftime('%d %b %Y, %I:%M %p IST')

CSS = """
@page { size: A4; margin: 10mm 14mm; }
body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11.5px; color: #111; }
h1 { font-size: 16px; text-align: center; margin: 0; } h2 { font-size: 20px; text-align: center; margin: 6px 0 2px; }
.sub { text-align: center; font-size: 11px; margin-bottom: 6px; } .rules { font-size: 10px; border: 1px solid #999; padding: 4px 7px; margin-bottom: 8px; }
table { width: 100%; border-collapse: collapse; } th, td { border: 1px solid #888; padding: 2.6px 6px; }
th { background: #e8e8e8; } .c { text-align: center; } .n { text-align: right; }
td.pts { font-weight: bold; font-size: 13px; } tr.top td { background: #fff6d6; font-weight: bold; }
.pb { break-before: page; }
"""
h = [f"<!doctype html><html><head><meta charset='utf-8'><title>Championship Standings</title><style>{CSS}</style></head><body>"]
for i, (tag, title, lst, rule) in enumerate(SECTIONS):
    rows = rows_of(lst)
    if i: h.append("<div class='pb'></div>")
    h.append("<h1>28th VTU Inter-Collegiate State Level Athletic Meet 2026 — Dr. ACS-AURA 2026</h1>"
             f"<h2>{E(title)}</h2><div class='sub'>Colleges in order of points · Generated {gen}</div><div class='rules'>{E(rule)} "
             "Equal points: more golds, then silvers, then bronzes.</div>"
             "<table><tr><th class='c'>Rank</th><th>College</th><th class='c'>Code</th><th class='c'>Gold</th><th class='c'>Silver</th><th class='c'>Bronze</th><th class='n'>Points</th></tr>")
    for x in rows:
        h.append(f"<tr{' class=top' if x['rank'] <= 3 else ''}><td class='c'>{x['rank']}</td><td>{E(x['college_name'])}</td><td class='c'>{E(x['college_code'])}</td>"
                 f"<td class='c'>{x['golds']}</td><td class='c'>{x['silvers']}</td><td class='c'>{x['bronzes']}</td><td class='n pts'>{P(x['total_points'])}</td></tr>")
    h.append(f"<tr><td></td><td><b>Total</b></td><td></td><td class='c'><b>{sum(x['golds'] for x in rows)}</b></td><td class='c'><b>{sum(x['silvers'] for x in rows)}</b></td>"
             f"<td class='c'><b>{sum(x['bronzes'] for x in rows)}</b></td><td class='n pts'>{P(sum(float(x['total_points']) for x in rows))}</td></tr></table>")
h.append('</body></html>')
out = os.path.join(ROOT, 'docs/private/reports/championship-standings.html'); open(out, 'w').write(''.join(h))
pdf = out[:-5] + '.pdf'
subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu', f'--print-to-pdf={pdf}', '--no-pdf-header-footer', 'file://' + out], capture_output=True, timeout=180)
print(pdf, os.path.getsize(pdf) if os.path.exists(pdf) else 'PDF FAILED')

# Excel
F = 'Arial'; thin = Side(style='thin', color='999999'); BOX = Border(left=thin, right=thin, top=thin, bottom=thin)
wb = Workbook(); wb.remove(wb.active)
for tag, title, lst, rule in SECTIONS:
    rows = rows_of(lst); ws = wb.create_sheet(tag)
    ws['A1'] = '28th VTU Inter-Collegiate State Level Athletic Meet 2026 — Dr. ACS-AURA 2026'; ws['A1'].font = Font(name=F, size=12, bold=True)
    ws['A2'] = f'{title} — colleges in order of points'; ws['A2'].font = Font(name=F, size=12, bold=True)
    ws['A3'] = rule + ' Equal points: more golds, then silvers, then bronzes. Source: live results, production database.'; ws['A3'].font = Font(name=F, size=9, italic=True)
    hdr = ['Rank', 'College', 'Code', 'Gold', 'Silver', 'Bronze', 'Points']
    for j, v in enumerate(hdr, 1):
        c = ws.cell(5, j, v); c.font = Font(name=F, size=10, bold=True); c.fill = PatternFill('solid', start_color='DDDDDD'); c.border = BOX; c.alignment = Alignment(horizontal='center')
    for i, x in enumerate(rows):
        rr = 6 + i
        for j, v in enumerate([x['rank'], x['college_name'], x['college_code'], x['golds'], x['silvers'], x['bronzes'], float(x['total_points'])], 1):
            c = ws.cell(rr, j, v); c.font = Font(name=F, size=10, bold=(j == 7 or x['rank'] <= 3)); c.border = BOX
            if j != 2: c.alignment = Alignment(horizontal='center')
            if j == 7: c.number_format = '0.##'
            if x['rank'] <= 3: c.fill = PatternFill('solid', start_color='FFF6D6')
    tr = 6 + len(rows); ws.cell(tr, 2, 'Total')
    for j in range(4, 8): ws.cell(tr, j, f'=SUM({"ABCDEFG"[j-1]}6:{"ABCDEFG"[j-1]}{tr-1})')
    for j in range(1, 8):
        c = ws.cell(tr, j); c.font = Font(name=F, size=10, bold=True); c.border = BOX; c.fill = PatternFill('solid', start_color='F0F0F0')
        if j != 2: c.alignment = Alignment(horizontal='center')
    for col, w in zip('ABCDEFG', (7, 55, 11, 8, 8, 8, 9)): ws.column_dimensions[col].width = w
    ws.freeze_panes = 'A6'
x = os.path.join(ROOT, 'docs/private/reports/championship-standings.xlsx'); wb.save(x); print(x)
