#!/usr/bin/env python3
"""Staging meet-day demo helper. Drives the REAL staging API (call room, referee, finalize, qualification, points).

    python3 scripts/staging/demo.py scan   100M-M              # roll call: scan everyone except 5-6 (they stay absent = DNS)
    python3 scripts/staging/demo.py scan   100M-M --leave 5-6 --stage HEATS
    python3 scripts/staging/demo.py round  100M-M              # finish ALL remaining heats of the current round
    python3 scripts/staging/demo.py event  100M-M              # finish the WHOLE event: remaining heats, semi-finals, final, points
    python3 scripts/staging/demo.py status 100M-M              # heats per round, how many are done

Typical show for 100m (men):
    1. call room app: open the roll call, scan ONE athlete by hand
    2. python3 scripts/staging/demo.py scan 100M-M          -> everyone else reports except 5-6
    3. call room app: "Prepare heats"  (you)
    4. referee app: run heat 1 by hand (you)
    5. python3 scripts/staging/demo.py round 100M-M         -> finishes the remaining heats; semi-finals appear
    6. referee app: run semi 1 by hand (you)
    7. python3 scripts/staging/demo.py round 100M-M         -> finishes the remaining semis; the final appears
    8. referee app: run the final by hand (you)  ... or finish everything at once from any point:
       python3 scripts/staging/demo.py event 100M-M
Works the same for HJ-M, LJ-M, SP-M (flight of everyone, then the final of the best 8) and DEC-M (one competition).
Staging only: it reads the staging database and the staging PINs from docs/private/logins/staging-demo.stag.md."""
import sys, os, re, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
env = dict(re.findall(r'^([A-Z0-9_]+)=(.*)$', open(os.path.join(ROOT, 'frontend/web/.env.stag')).read(), re.M))
os.environ['DB'] = env['SUPABASE_DB_URL'].strip('"\'')
import run_meet as rm
from meet_driver import call, pin_login

RANK = {'QUALIFYING': 1, 'HEATS': 1, 'SEMI_FINAL': 2, 'FINAL': 3}
DONE = ('COMPLETED', 'OFFICIAL')


def event_row(code):
    r = rm.sql(f"select id, category from events where code='{code}'")
    if not r:
        sys.exit(f'Unknown event code {code}')
    return r[0]


def heats_of(eid):
    return rm.sql(f"select id, stage, heat_number, status from heats where event_id='{eid}' order by heat_number")


def status(code):
    eid, cat = event_row(code)
    hs = heats_of(eid)
    if not hs:
        print(f'{code}: no heats drawn yet')
        return
    for st in sorted({h[1] for h in hs}, key=lambda s: RANK.get(s, 9)):
        mine = [h for h in hs if h[1] == st]
        print(f'  {st:11s} {sum(1 for h in mine if h[3] in DONE)}/{len(mine)} heats done')
    pts = rm.sql(f"select count(*) from team_points where event_id='{eid}'")[0][0]
    print(f'  points rows: {pts}')


def scan(code, stage, leave):
    tok = pin_login('call_room_official')
    s, j = call('GET', '/callroom/rollcalls', None, tok)
    row = next((r for r in j.get('rollCalls', []) if r['eventCode'] == code and (stage is None or r['stage'] == stage)), None)
    if not row:
        sys.exit(f'{code} is not on the roll call list')
    if row['state'] == 'NOT_OPEN':
        s, j = call('POST', '/callroom/rollcalls/open', {'eventId': row['eventId'], 'stage': row['stage']}, tok)
        print('opened the roll call', s)
    elif row['state'] != 'OPEN':
        sys.exit(f"The roll call is {row['state']} (heats already prepared). Nothing to scan.")
    s, j = call('GET', f"/callroom/rollcalls/{row['eventId']}?stage={row['stage']}", None, tok)
    todo = [e for e in j['entries'] if e['status'] != 'REPORTED' and e.get('profiles') and e['profiles'].get('bid_number')]
    lo, hi = (leave.split('-') + [leave])[:2] if '-' in leave else (leave, leave)
    n_leave = min(len(todo), random.randint(int(lo), int(hi)))
    random.shuffle(todo)
    stay = todo[:n_leave]
    go = todo[n_leave:]
    ok = 0
    for e in go:
        s, r = call('POST', '/callroom/rollcalls/scan', {'eventId': row['eventId'], 'stage': row['stage'], 'bib': int(e['profiles']['bid_number'])}, tok)
        ok += (s == 200)
        if s != 200:
            print('  failed', e['profiles']['bid_number'], s, r.get('error'))
    print(f"{code} {row['stage']}: {len(j['entries'])} on the list, scanned {ok}, left absent: "
          + ', '.join(f"{e['profiles']['bid_number']} {e['profiles']['sslc_name']}" for e in stay))
    print('Now prepare the heats in the call room app.')


def round_(code, one_round=True):
    eid, cat = event_row(code)
    rm.tokens()
    rm.TOK['ref'] = rm.TOK['adm']       # finalize as the meet admin (any event)
    ran = 0
    while True:
        pending = [h for h in heats_of(eid) if h[3] not in DONE]
        if not pending:
            break
        first = min(RANK.get(h[1], 9) for h in pending)
        batch = [h for h in pending if RANK.get(h[1], 9) == first]
        label = batch[0][1]
        for h in batch:
            r = rm.run_heat(h[0], code, cat, False)
            ran += 1
            if r.get('finalize') != 200:
                print(f"  !! {label} heat {h[2]}: {({k: v for k, v in r.items() if k.endswith('err')})}")
        print(f'  {label}: finished {len(batch)} heat(s)')
        if one_round:
            break
    status(code)
    if not ran:
        print('Nothing left to run.')


if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) < 2 or a[0] not in ('scan', 'round', 'event', 'status'):
        sys.exit(__doc__)
    cmd, code = a[0], a[1].upper()
    if cmd == 'status':
        status(code)
    elif cmd == 'scan':
        scan(code, a[a.index('--stage') + 1] if '--stage' in a else None, a[a.index('--leave') + 1] if '--leave' in a else '5-6')
    elif cmd == 'round':
        round_(code, True)
    else:
        round_(code, False)
