#!/usr/bin/env python3
"""Scans athletes into an OPEN roll call on STAGING through the real call-room API (same as the scanner).
    python3 scripts/staging/scan_rollcall.py 100M2-M              # scan everyone on the roll call who has not reported
    python3 scripts/staging/scan_rollcall.py 100M2-M --stage HEATS --skip 368   # leave bib 368 for you to scan by hand
Open the roll call in the call-room app first. Scanning an athlete twice is harmless."""
import sys, os, re
sys.path.insert(0, os.path.dirname(__file__))
from meet_driver import call, pin_login
args = sys.argv[1:]
if not args: sys.exit(__doc__)
code = args[0]
stage = args[args.index('--stage') + 1] if '--stage' in args else 'HEATS'
skip = {int(x) for x in (args[args.index('--skip') + 1].split(',') if '--skip' in args else [])}
limit = int(args[args.index('--limit') + 1]) if '--limit' in args else None   # scan only this many; the rest stay not reported (DNS at Prepare heats)
if os.environ.get('CALLROOM_PIN'):   # PIN changed since staging-demo.stag.md was written
    import meet_driver; meet_driver.PINS['call_room_official'] = os.environ['CALLROOM_PIN']
tok = pin_login('call_room_official')
s, j = call('GET', '/callroom/rollcalls', None, tok)
ev = next((r for r in j.get('rollCalls', []) if r['eventCode'] == code and r['stage'] == stage), None)
if not ev: sys.exit(f'{code} {stage} not found on the roll call list')
if ev['state'] != 'OPEN': sys.exit(f"Roll call is {ev['state']}: open it in the call-room app first")
s, j = call('GET', f"/callroom/rollcalls/{ev['eventId']}?stage={stage}", None, tok)
todo = [e for e in j['entries'] if e['status'] not in ('REPORTED', 'SCRATCH') and e.get('profiles') and e['profiles'].get('bid_number') not in skip]
if limit is not None:
    already = sum(e['status'] == 'REPORTED' for e in j['entries'])
    todo = sorted(todo, key=lambda e: e['profiles']['bid_number'])[:max(0, limit - already)]   # --limit = total reported at the end
print(f"{code}: {len(j['entries'])} on the list, {len(todo)} to scan, skipping {sorted(skip) or 'none'}")
ok = 0
for e in todo:
    s, r = call('POST', '/callroom/rollcalls/scan', {'eventId': ev['eventId'], 'stage': stage, 'bib': int(e['profiles']['bid_number'])}, tok)
    ok += (s == 200)
    if s != 200: print('  failed', e['profiles']['bid_number'], s, r.get('error'))
print(f'scanned {ok}/{len(todo)}')
