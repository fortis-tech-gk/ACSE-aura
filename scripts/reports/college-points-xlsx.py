#!/usr/bin/env python3
"""Excel versions of the college points reports (PRODUCTION, read-only):
    python3 scripts/reports/college-points-xlsx.py
      -> docs/private/reports/college-points-alphabetical.xlsx / college-points-by-points.xlsx
         (Summary sheet + Points per event sheet, one row per placing)
      -> docs/private/reports/college-points-grid-alphabetical.xlsx / college-points-grid-by-points.xlsx
         (one row per college, one column per event; sheets Overall, Men, Women)
Same data as college-points-pdf.py / college-points-grid-pdf.py. Totals are Excel formulas; the script checks
them against get_championship_standings(). Half Marathon counts for nothing (0097) and is left out."""
import os, re, json, subprocess, urllib.parse
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter as L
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

ORDER = {'track_sprint': 1, 'track_hurdles': 2, 'track_distance': 3, 'road': 4, 'field_horizontal_jump': 6, 'field_vertical_jump': 7, 'field_throw': 8, 'combined': 9, 'relay': 10}
GORD = {'men': 0, 'women': 1, 'mixed': 2}
events = js("select json_agg(e) from (select id, code, name, gender, category from events where upper(code) not in ('HM-M','HM-W')) e")
events.sort(key=lambda e: (GORD[e['gender']], ORDER.get(e['category'], 9), e['code']))
rows = js("""
select json_agg(x) from (
  select tp.college_id, e.id ev_id, e.code ev_code, e.name ev_name, e.gender ev_gender, e.category,
         tp.place, tp.points::float pts, s.gender squad_gender,
         coalesce(p.sslc_name, (select string_agg(rp.sslc_name, ', ' order by rm.leg_order nulls last, rp.sslc_name)
           from relay_members rm join profiles rp on rp.id = rm.profile_id
           where rm.relay_team_id = tp.relay_team_id and not coalesce(rm.is_reserve, false) and rm.leg_order is not null), 'Relay team') who,
         p.bid_number bib
  from team_points tp join events e on e.id = tp.event_id join squads s on s.id = tp.squad_id
  left join profiles p on p.id = tp.profile_id
  where upper(e.code) not in ('HM-M', 'HM-W')
) x""") or []
st = js("select get_championship_standings()")
overall = {r['college_id']: r for r in st['combined']}
menS = {r['college_id']: float(r['total_points']) for r in st['mens']}
womenS = {r['college_id']: float(r['total_points']) for r in st['womens']}
DIV = {'men': {r['college_id']: r for r in st['mens']}, 'women': {r['college_id']: r for r in st['womens']}}

cols = {}
for r in rows:
    r['counts'] = 'Overall only' if r['ev_gender'] == 'mixed' else ('Men' if r['squad_gender'] == 'men' else 'Women')
    c = cols.setdefault(r['college_id'], {'rows': [], 'cells': {}})
    c['rows'].append(r); c['cells'][r['ev_id']] = c['cells'].get(r['ev_id'], 0) + r['pts']
for cid, c in cols.items():
    o = overall[cid]; c.update(id=cid, name=o['college_name'], code=o['college_code'], rank=o['rank'])
    c['rows'].sort(key=lambda r: (GORD[r['ev_gender']], ORDER.get(r['category'], 9), r['ev_code'], r['place']))
    tot = sum(r['pts'] for r in c['rows']); mn = sum(r['pts'] for r in c['rows'] if r['counts'] == 'Men'); wm = sum(r['pts'] for r in c['rows'] if r['counts'] == 'Women')
    c['men'], c['women'] = mn, wm
    if abs(tot - float(o['total_points'])) > .001 or abs(mn - menS.get(cid, 0)) > .001 or abs(wm - womenS.get(cid, 0)) > .001:
        raise SystemExit(f"Totals differ from the standings for {c['code']}")
cols = list(cols.values())
ORDERS = [('alphabetical', 'A–Z', sorted(cols, key=lambda c: c['name'].lower())), ('by-points', 'by Overall points', sorted(cols, key=lambda c: c['rank']))]

F = 'Arial'
HDR = PatternFill('solid', start_color='DDDDDD'); TOT = PatternFill('solid', start_color='E9F6E6')
FILL = {'men': PatternFill('solid', start_color='E6EFFF'), 'women': PatternFill('solid', start_color='FFE9F1'), 'mixed': PatternFill('solid', start_color='EEE6FF')}
thin = Side(style='thin', color='999999'); BOX = Border(left=thin, right=thin, top=thin, bottom=thin)
TITLE = '28th VTU Inter-Collegiate State Level Athletic Meet 2026 — Dr. ACS-AURA 2026'
NOTE = ('Points: individual events, Decathlon and Heptathlon 1st 5, 2nd 3, 3rd 1; relays 1st 10, 2nd 6, 3rd 2. '
        'The 4x400m Mixed Relay counts for the Overall total only. The 21 km Half Marathon does not count and is left out. '
        'Source: live results (team_points), production database.')
def style(ws, r1, r2, c1, c2, bold=False, fill=None, center=False):
    for row in ws.iter_rows(min_row=r1, max_row=r2, min_col=c1, max_col=c2):
        for cell in row:
            cell.font = Font(name=F, size=10, bold=bold); cell.border = BOX
            if fill: cell.fill = fill
            if center: cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
def head(ws, title, ncol):
    ws['A1'] = TITLE; ws['A1'].font = Font(name=F, size=13, bold=True)
    ws['A2'] = title; ws['A2'].font = Font(name=F, size=11, bold=True)
    ws['A3'] = NOTE; ws['A3'].font = Font(name=F, size=9, italic=True)

def div_sheet(wb, div, label, tag):
    D = DIV[div]; evs = [e for e in events if e['gender'] == div]
    dc = [c for c in cols if c[div] > 0]
    ordered = sorted(dc, key=lambda c: c['name'].lower()) if tag == 'alphabetical' else sorted(dc, key=lambda c: D[c['id']]['rank'])
    ws = wb.create_sheet(div.title())
    head(ws, f"Best {div.title()}'s College — Points by Event — colleges {label}", 0)
    ws['A3'] = (f"Best {div.title()}'s College: the {div}'s events only, relays included. Points: individual events, "
                f"{'Decathlon' if div == 'men' else 'Heptathlon'} 1st 5, 2nd 3, 3rd 1; relays 1st 10, 2nd 6, 3rd 2. "
                "The 4x400m Mixed Relay and the 21 km Half Marathon do not count. Source: live results, production database.")
    c0 = 4; cT = c0 + len(evs); cG, cS, cB, cR = cT + 1, cT + 2, cT + 3, cT + 4
    ws.cell(5, c0, f"{div.upper()}'S EVENTS"); ws.merge_cells(start_row=5, start_column=c0, end_row=5, end_column=cT - 1)
    for j, h in enumerate(['#', 'College', 'Code'], 1): ws.cell(6, j, h)
    for i, e in enumerate(evs):
        ws.cell(6, c0 + i, re.sub(r'\s*\((Men|Women)\)|\s+(Men|Women)$', '', e['name']).replace(' Relay', '').strip())
    for k, h in ((cT, f'{div.title()} total'), (cG, 'Gold'), (cS, 'Silver'), (cB, 'Bronze'), (cR, f"{div.title()}'s rank")): ws.cell(6, k, h)
    style(ws, 5, 6, 1, cR, bold=True, fill=HDR, center=True)
    for k in range(c0, cT): ws.cell(5, k).fill = ws.cell(6, k).fill = FILL[div]
    ws.cell(5, cT).fill = ws.cell(6, cT).fill = TOT
    for k in range(c0, cR + 1): ws.cell(6, k).alignment = Alignment(text_rotation=90, horizontal='center', vertical='bottom')
    ws.row_dimensions[6].height = 110
    for i, c in enumerate(ordered, 1):
        rr = 6 + i; d = D[c['id']]
        ws.cell(rr, 1, i); ws.cell(rr, 2, c['name']); ws.cell(rr, 3, c['code'])
        for j, e in enumerate(evs):
            v = c['cells'].get(e['id'], 0)
            if v: ws.cell(rr, c0 + j, v)
        ws.cell(rr, cT, f'=SUM({L(c0)}{rr}:{L(cT - 1)}{rr})')
        ws.cell(rr, cG, d['golds']); ws.cell(rr, cS, d['silvers']); ws.cell(rr, cB, d['bronzes']); ws.cell(rr, cR, d['rank'])
    gl = 6 + len(ordered); ws.cell(gl + 1, 2, 'Event total')
    for k in range(c0, cB + 1): ws.cell(gl + 1, k, f'=SUM({L(k)}7:{L(k)}{gl})')
    style(ws, 7, gl + 1, 1, cR); style(ws, gl + 1, gl + 1, 1, cR, bold=True, fill=PatternFill('solid', start_color='F0F0F0'))
    for row in ws.iter_rows(min_row=7, max_row=gl + 1, min_col=1, max_col=cR):
        for cell in row:
            if cell.column != 2: cell.alignment = Alignment(horizontal='center')
            if c0 <= cell.column < cT: cell.number_format = '0;-0;'
            if cell.column == cT: cell.fill = TOT; cell.font = Font(name=F, size=10, bold=True); cell.number_format = '0;-0;0'
    ws.column_dimensions['A'].width = 4; ws.column_dimensions['B'].width = 50; ws.column_dimensions['C'].width = 10
    for k in range(c0, cR + 1): ws.column_dimensions[L(k)].width = 5
    ws.column_dimensions[L(cT)].width = 7
    ws.freeze_panes = ws.cell(7, c0)
    ws.page_setup.orientation = 'landscape'; ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 1; ws.sheet_properties.pageSetUpPr.fitToPage = True

out = os.path.join(ROOT, 'docs/private/reports')
for tag, label, ordered in ORDERS:
    # ---- list workbook: Points per event + Summary (formulas over the detail sheet)
    wb = Workbook(); su = wb.active; su.title = 'Summary'; de = wb.create_sheet('Points per event')
    head(de, f'College Points per Event — colleges {label}', 10)
    H = ['#', 'College', 'Code', 'Event', 'Event section', 'Place', 'Athlete / Relay runners', 'Bib', 'Points', 'Counts for']
    for j, h in enumerate(H, 1): de.cell(5, j, h)
    style(de, 5, 5, 1, len(H), bold=True, fill=HDR, center=True)
    r = 6
    for i, c in enumerate(ordered, 1):
        for x in c['rows']:
            de.append([i, c['name'], c['code'], x['ev_name'], x['ev_gender'].title(), x['place'], x['who'], x['bib'], x['pts'], x['counts']])
            r += 1
    last = r - 1
    style(de, 6, last, 1, len(H))
    for row in de.iter_rows(min_row=6, max_row=last):
        for k in (0, 2, 5, 7, 8): row[k].alignment = Alignment(horizontal='center')
        row[8].number_format = '0;-0;0'
    for col, w in zip('ABCDEFGHIJ', (5, 46, 11, 30, 10, 7, 60, 8, 8, 13)): de.column_dimensions[col].width = w
    de.freeze_panes = 'A6'; de.auto_filter.ref = f'A5:J{last}'

    head(su, f'College Points — Summary, colleges {label}', 9)
    SH = ['#', 'College', 'Code', 'Overall rank', 'Men points', 'Women points', 'Overall points', 'Gold', 'Silver', 'Bronze']
    for j, h in enumerate(SH, 1): su.cell(5, j, h)
    style(su, 5, 5, 1, len(SH), bold=True, fill=HDR, center=True)
    rng = lambda col: f"'Points per event'!${col}$6:${col}${last}"
    for i, c in enumerate(ordered, 1):
        rr = 5 + i
        su.append([i, c['name'], c['code'], c['rank'],
                   f'=SUMIFS({rng("I")},{rng("C")},C{rr},{rng("J")},"Men")',
                   f'=SUMIFS({rng("I")},{rng("C")},C{rr},{rng("J")},"Women")',
                   f'=SUMIFS({rng("I")},{rng("C")},C{rr})',
                   f'=COUNTIFS({rng("C")},C{rr},{rng("F")},1)', f'=COUNTIFS({rng("C")},C{rr},{rng("F")},2)', f'=COUNTIFS({rng("C")},C{rr},{rng("F")},3)'])
    sl = 5 + len(ordered)
    su.cell(sl + 1, 2, 'Total')
    for k in range(5, 11): su.cell(sl + 1, k, f'=SUM({L(k)}6:{L(k)}{sl})')
    style(su, 6, sl + 1, 1, len(SH)); style(su, sl + 1, sl + 1, 1, len(SH), bold=True, fill=TOT)
    for row in su.iter_rows(min_row=6, max_row=sl + 1, min_col=1, max_col=10):
        for cell in row:
            if cell.column != 2: cell.alignment = Alignment(horizontal='center')
            if cell.column >= 5: cell.number_format = '0;-0;0'
    for k in range(6, sl + 1): su.cell(k, 7).font = Font(name=F, size=10, bold=True)
    for col, w in zip('ABCDEFGHIJ', (5, 50, 11, 9, 9, 9, 10, 7, 7, 7)): su.column_dimensions[col].width = w
    su.freeze_panes = 'A6'
    p = os.path.join(out, f'college-points-{tag}.xlsx'); wb.save(p); print(p)

    # ---- grid workbook: one row per college, one column per event
    wb = Workbook(); ws = wb.active; ws.title = 'Overall'
    head(ws, f'College Points by Event — colleges {label}', 0)
    ne = len(events); c0 = 4; cM = c0 + ne; cW, cT, cR = cM + 1, cM + 2, cM + 3
    men_c = [c0 + i for i, e in enumerate(events) if e['gender'] == 'men']; wom_c = [c0 + i for i, e in enumerate(events) if e['gender'] == 'women']
    for g, cs in (('MEN', men_c), ('WOMEN', wom_c), ('MIXED', [c0 + i for i, e in enumerate(events) if e['gender'] == 'mixed'])):
        ws.cell(5, cs[0], g)
        if len(cs) > 1: ws.merge_cells(start_row=5, start_column=cs[0], end_row=5, end_column=cs[-1])
    ws.cell(5, cM, 'POINTS'); ws.merge_cells(start_row=5, start_column=cM, end_row=5, end_column=cT)
    for j, h in enumerate(['#', 'College', 'Code'], 1): ws.cell(6, j, h)
    for i, e in enumerate(events):
        ws.cell(6, c0 + i, re.sub(r'\s*\((Men|Women)\)|\s+(Men|Women)$', '', e['name']).replace(' Relay', '').strip())
    for k, h in ((cM, 'Men total'), (cW, 'Women total'), (cT, 'OVERALL'), (cR, 'Overall rank')): ws.cell(6, k, h)
    style(ws, 5, 6, 1, cR, bold=True, fill=HDR, center=True)
    for i, e in enumerate(events): ws.cell(5, c0 + i).fill = ws.cell(6, c0 + i).fill = FILL[e['gender']]
    for k in (cM, cW, cT): ws.cell(5, k).fill = ws.cell(6, k).fill = TOT
    for k in range(c0, cR + 1): ws.cell(6, k).alignment = Alignment(text_rotation=90, horizontal='center', vertical='bottom', wrap_text=False)
    ws.row_dimensions[6].height = 120
    for i, c in enumerate(ordered, 1):
        rr = 6 + i
        ws.cell(rr, 1, i); ws.cell(rr, 2, c['name']); ws.cell(rr, 3, c['code'])
        for j, e in enumerate(events):
            v = c['cells'].get(e['id'], 0)
            if v: ws.cell(rr, c0 + j, v)
        # Men / Women totals: that squad's points in the division's events (a college's own squad scores its own division)
        ws.cell(rr, cM, f'=SUM({L(men_c[0])}{rr}:{L(men_c[-1])}{rr})')
        ws.cell(rr, cW, f'=SUM({L(wom_c[0])}{rr}:{L(wom_c[-1])}{rr})')
        ws.cell(rr, cT, f'=SUM({L(c0)}{rr}:{L(cM - 1)}{rr})')
        ws.cell(rr, cR, c['rank'])
    gl = 6 + len(ordered); ws.cell(gl + 1, 2, 'Event total')
    for k in range(c0, cT + 1): ws.cell(gl + 1, k, f'=SUM({L(k)}7:{L(k)}{gl})')
    style(ws, 7, gl + 1, 1, cR); style(ws, gl + 1, gl + 1, 1, cR, bold=True, fill=PatternFill('solid', start_color='F0F0F0'))
    for row in ws.iter_rows(min_row=7, max_row=gl + 1, min_col=1, max_col=cR):
        for cell in row:
            if cell.column != 2: cell.alignment = Alignment(horizontal='center')
            if cell.column >= c0: cell.number_format = '0;-0;'
            if cell.column in (cM, cW, cT): cell.fill = TOT; cell.font = Font(name=F, size=10, bold=True); cell.number_format = '0;-0;0'
    ws.column_dimensions['A'].width = 4; ws.column_dimensions['B'].width = 48; ws.column_dimensions['C'].width = 10
    for k in range(c0, cR + 1): ws.column_dimensions[L(k)].width = 4.6
    for k in (cM, cW, cT): ws.column_dimensions[L(k)].width = 6.5
    ws.freeze_panes = ws.cell(7, c0)
    ws.page_setup.orientation = 'landscape'; ws.page_setup.paperSize = ws.PAPERSIZE_A3
    ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 1; ws.sheet_properties.pageSetUpPr.fitToPage = True
    div_sheet(wb, 'men', label, tag); div_sheet(wb, 'women', label, tag)
    p = os.path.join(out, f'college-points-grid-{tag}.xlsx'); wb.save(p); print(p)
