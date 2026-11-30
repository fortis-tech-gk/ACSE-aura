"""Finishes every unfinished event on STAGING through the real API: roll call (scan everyone, prepare heats) -> referee -> finalize."""
import sys, os, re, random
sys.path.insert(0, os.path.dirname(__file__))
env = dict(re.findall(r'^([A-Z0-9_]+)=(.*)$', open(os.path.join(os.path.dirname(__file__), '../../frontend/web/.env.stag')).read(), re.M))
os.environ['DB'] = env['SUPABASE_DB_URL'].strip('"\'')
import run_meet as rm
from meet_driver import call
rm.RANGES.update({'100M2': rm.RANGES['100M']}); rm.tokens(); T = rm.TOK; sql = rm.sql
def stage_of(code): return 'HEATS' if code.startswith(('4X400M', '200M')) else 'FINAL'

def roll_call(code, stage):
    eid = sql(f"select id from events where code='{code}'")[0][0]
    st = sql(f"select status from roll_calls where event_id='{eid}' and stage='{stage}'")
    if not st: print(' open', code, call('POST', '/callroom/rollcalls/open', {'eventId': eid, 'stage': stage}, T['cr'])[0])
    s, j = call('GET', f'/callroom/rollcalls/{eid}?stage={stage}', None, T['cr'])
    n = 0
    for e in j['entries']:
        if e['status'] == 'REPORTED': continue
        p = e.get('profiles') or next((m['profiles'] for m in (e.get('relay_teams') or {}).get('relay_members', []) if not m.get('is_reserve')), None)
        if not p: continue
        n += call('POST', '/callroom/rollcalls/scan', {'eventId': eid, 'stage': stage, 'bib': int(p['bid_number'])}, T['cr'])[0] == 200
    print(' scanned', code, n)
    s, j = call('POST', '/callroom/rollcalls/prepare', {'eventId': eid, 'stage': stage, 'numLanes': 8}, T['cr']); print(' prepare', code, s, str(j.get('error', ''))[:100])

for code in ('HT-W', 'PV-M', 'HT-M', '4X400M-M', '4X400M-W'):
    eid = sql(f"select id from events where code='{code}'")[0][0]
    if sql(f"select count(*) from heats where event_id='{eid}'")[0][0] == '0': roll_call(code, stage_of(code))
for code in ('PV-W', 'PV-M', 'HT-W', 'HT-M', 'LJ-M', '200M-M', '4X400M-M', '4X400M-W', '4X400M-MIX'):
    try: rm.run_event(code)
    except Exception as ex: print('!!', code, str(ex)[:200])

# Decathlon Day 2
hid = sql("select h.id from heats h join events e on e.id=h.event_id where e.code='DEC2-M'")[0][0]
R = {'110H': (14.6, 17.5), 'DT': (28, 42), 'PV': (3.0, 4.4), 'JT': (38, 58), '1500M': (255, 330)}
rnd = random.Random(9); st = []
for (a,) in sql(f"select id from heat_athletes where heat_id='{hid}'"):
    for d, (lo, hi) in R.items(): st.append(f"select submit_combined_result('{a}', '{d}', {round(rnd.uniform(lo, hi), 2)}, 'FINISHED', (select id from staff where role='referee' limit 1));")
sql('\n'.join(st), False)
print('DEC2 finalize', call('POST', '/combined/finalize', {'heatId': hid}, T['ref']))
print(sql("select e.code, count(distinct h.id) filter (where h.status<>'COMPLETED'), (select count(*) from team_points tp where tp.event_id=e.id) from events e left join heats h on h.event_id=e.id group by e.id, e.code order by 1"))
