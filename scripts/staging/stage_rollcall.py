"""Redo the staged events with the ROLL CALL flow (0049): HT-W roll call open, PV-M open with the existing athletes scanned,
PV-W roll call closed and heats prepared. Staging only. Resets only the heats I drew this session (no results on them)."""
import sys, os, re
sys.path.insert(0, os.path.dirname(__file__))
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
env = dict(re.findall(r'^([A-Z0-9_]+)=(.*)$', open(os.path.join(ROOT, 'frontend/web/.env.stag')).read(), re.M))
os.environ['DB'] = env['SUPABASE_DB_URL'].strip('"\'')
import run_meet as rm
from meet_driver import call
rm.tokens(); T = rm.TOK; sql = rm.sql
eid = lambda c: sql(f"select id from events where code='{c}'")[0][0]
def reset(c):
    e = eid(c)
    done = sql(f"select count(*) from heats where event_id='{e}' and status in ('COMPLETED','OFFICIAL')")[0][0]
    pts = sql(f"select count(*) from team_points where event_id='{e}'")[0][0]
    print(c, 'completed heats:', done, 'points rows:', pts)
    if done != '0' or pts != '0': sys.exit('refusing to reset an event that has results')
    sql(f"delete from team_points where event_id='{e}'; delete from heats where event_id='{e}';", False)
def rc_open(c):
    s, j = call('POST', '/callroom/rollcalls/open', {'eventId': eid(c), 'stage': 'FINAL'}, T['cr']); print('open', c, s, str(j)[:120])
def scan(c, skip=None):
    bibs = sql(f"select distinct p.bid_number from registrations r join profiles p on p.id=r.profile_id join squads s on s.id=p.squad_id join colleges co on co.id=s.college_id where r.event_id='{eid(c)}' and r.kind='regular' and p.accreditation_status='ACCREDITED'" + (f" and co.code<>'{skip}'" if skip else ''))
    ok = 0
    for (b,) in bibs:
        s, j = call('POST', '/callroom/rollcalls/scan', {'eventId': eid(c), 'stage': 'FINAL', 'bib': int(b)}, T['cr']); ok += (s == 200)
    print('scan', c, ok, '/', len(bibs))
for c in ('HT-W', 'PV-M', 'PV-W'): reset(c)
rc_open('HT-W')
rc_open('PV-M'); scan('PV-M', skip='S7RACE')
rc_open('PV-W'); scan('PV-W')
s, j = call('POST', '/callroom/rollcalls/prepare', {'eventId': eid('PV-W'), 'stage': 'FINAL', 'numLanes': 8}, T['cr']); print('prepare PV-W', s, str(j)[:200])
