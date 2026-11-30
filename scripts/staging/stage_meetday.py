"""Puts untouched staging events into different meet-day states for the live demo (real API, staging only).
   HT-M undrawn | HT-W drawn | PV-M call room open (existing athletes scanned, S7RACE not) | PV-W on track | 200M-W fully run."""
import sys, os, re
sys.path.insert(0, os.path.dirname(__file__))
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
env = dict(re.findall(r'^([A-Z0-9_]+)=(.*)$', open(os.path.join(ROOT, 'frontend/web/.env.stag')).read(), re.M))
os.environ['DB'] = env['SUPABASE_DB_URL'].strip('"\'')
import run_meet as rm
from meet_driver import call
rm.tokens(); T = rm.TOK
sql = rm.sql
def eid(code): return sql(f"select id from events where code='{code}'")[0][0]
def draw(code, stage):
    if sql(f"select count(*) from heats where event_id='{eid(code)}'")[0][0] != '0':
        print(code, 'already has heats - skipped'); return
    s, j = call('POST', '/schedule/draw', {'eventId': eid(code), 'stage': stage, 'numLanes': 8}, T['adm']); print('draw', code, s, str(j)[:160])
def heats(code): return [r[0] for r in sql(f"select id from heats where event_id='{eid(code)}' order by stage, heat_number")]
def open_and_scan(hid, skip_college=None):
    s, j = call('PATCH', f'/schedule/heats/{hid}/status', {'status': 'CALL_ROOM'}, T['cr']); print('open', s, str(j)[:100])
    rows = sql(f"select ha.id from heat_athletes ha join profiles p on p.id=ha.profile_id join squads s on s.id=p.squad_id join colleges c on c.id=s.college_id where ha.heat_id='{hid}'" + (f" and c.code<>'{skip_college}'" if skip_college else ''))
    for (hid_a,) in rows:
        sql(f"select record_call_room_inspection('{hid_a}', (select id from staff where role='call_room_official' limit 1), 'REPORTED', true, 9.0, true, '');", False)
    print('scanned', len(rows))

step = sys.argv[1]
if step == 'draw':
    for c, st in (('HT-W', 'FINAL'), ('PV-M', 'FINAL'), ('PV-W', 'FINAL'), ('200M-W', 'HEATS')): draw(c, st)
elif step == 'pvm':
    open_and_scan(heats('PV-M')[0], skip_college='S7RACE')
elif step == 'pvw':
    h = heats('PV-W')[0]; open_and_scan(h)
    s, j = call('POST', f'/callroom/advance/{h}', {}, T['adm']); print('advance', s, str(j)[:120])
elif step == 'run200':
    rm.run_event('200M-W')
