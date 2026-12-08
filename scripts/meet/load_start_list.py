#!/usr/bin/env python3
"""Load the photo finish vendor's start list (heats / flights, lanes, bibs) as the first round.

    python3 -I scripts/meet/load_start_list.py --db-env DB --pdf "docs/Day-1/<start list>.pdf" \
        [--extras scripts/meet/day1_extras.json] [--apply] [--replace]

Without --apply it only checks and prints the report (nothing is written).
The heats are written as premade (migration 0077), status SCHEDULED: the call room scans people in
on the event roll call and at the start time the API closes them (not scanned = DNS).

Extras (JSON), for what the vendor's sheet is missing or gets wrong:
  {"team_colleges": {"100148": "RVCE"},             vendor team number -> our college code
   "add": [{"event": "800M-W", "group": 8, "order": 8, "bib": 2569},
           {"event": "4X100M-M", "group": 9, "order": 8, "college": "RVCE"}],
   "events": [{"event": "JT-W", "entries": [2162, 2168, ...]}]}   a whole event not on the sheet (one group)
"""
import argparse
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from start_list_parse import parse, pdf_text  # noqa: E402

STAGE_RANK = {'QUALIFYING': 1, 'HEATS': 1, 'SEMI_FINAL': 2, 'FINAL': 3}


def psql(db, args, **kw):
    """psql without ever printing the connection string (it holds the password)"""
    r = subprocess.run(['psql', db, '-v', 'ON_ERROR_STOP=1', *args], capture_output=True, text=True, **kw)
    if r.returncode != 0:
        sys.exit(f'Database error: {r.stderr.strip()}')
    return r.stdout


def q(db, sql):
    """Run a query that returns one json value"""
    out = psql(db, ['-At', '-c', sql]).strip()
    return json.loads(out) if out else None


def lit(s):
    return "'" + str(s).replace("'", "''") + "'"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--db-env', required=True, help='name of the environment variable holding the connection string')
    ap.add_argument('--pdf', required=True)
    ap.add_argument('--extras')
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--replace', action='store_true', help='replace premade heats not started yet')
    ap.add_argument('--only', help='comma-separated event codes')
    a = ap.parse_args()
    a.db = os.environ.get(a.db_env) or sys.exit(f'{a.db_env} is not set')

    events = parse(pdf_text(a.pdf))
    extras = json.load(open(a.extras)) if a.extras else {}
    for xe in extras.get('events', []):
        events.append({'code': xe['event'], 'title': xe['event'], 'round': 'FINAL', 'groups': [
            {'kind': 'Flight', 'number': 1, 'entries': [(i + 1, '', int(b), '') for i, b in enumerate(xe['entries'])]}]})
    if a.only:
        keep = set(a.only.split(','))
        events = [e for e in events if e['code'] in keep]
    # Decathlon / heptathlon groups are sent from the call room's roll call ("Send group"), not loaded
    combined = [e['title'] for e in events if not e['code'] and re.search(r'\b(Dec|Hep)\b', e['title'])]
    if combined:
        print(f"Skipped (combined events, groups sent from the roll call): {', '.join(combined)}")
    events = [e for e in events if e['code'] or not re.search(r'\b(Dec|Hep)\b', e['title'])]
    unknown = [e['title'] for e in events if not e['code']]
    if unknown:
        sys.exit(f'Unknown vendor event names: {unknown}')

    codes = sorted({e['code'] for e in events})
    db_events = {r['code']: r for r in q(a.db, f"""
        select coalesce(json_agg(json_build_object('id', e.id, 'code', e.code, 'name', e.name, 'category', e.category,
          'items', (select json_agg(json_build_object('id', si.id, 'stage', si.stage, 'date', ss.session_date, 'time', si.scheduled_time))
                    from schedule_items si join schedule_sessions ss on ss.id = si.session_id where si.event_id = e.id),
          'heats', (select json_agg(json_build_object('id', h.id, 'stage', h.stage, 'status', h.status, 'premade', h.premade)) from heats h where h.event_id = e.id))), '[]')
        from events e where e.code in ({','.join(lit(c) for c in codes)})""")}
    missing = [c for c in codes if c not in db_events]
    if missing:
        sys.exit(f'Events not in the database: {missing}')

    # Everyone with a bib, and their college
    people = {r['bib']: r for r in q(a.db, """
        select json_agg(json_build_object('id', p.id, 'bib', p.bid_number, 'name', p.sslc_name, 'acc', p.accreditation_status,
          'college', c.code, 'pay', s.payment_status,
          'regs', (select json_agg(json_build_object('event', r.event_id, 'kind', r.kind)) from registrations r where r.profile_id = p.id)))
        from profiles p join squads s on s.id = p.squad_id join colleges c on c.id = s.college_id where p.bid_number is not null""")}

    # Vendor college name (cut at 20 letters) -> our college code, learnt from the individual entries
    votes = {}
    for e in events:
        for g in e['groups']:
            for (_, _, bib, col) in g['entries']:
                if col and bib in people:
                    votes.setdefault(col, {}).setdefault(people[bib]['college'], 0)
                    votes[col][people[bib]['college']] += 1
    vendor_college = {col: max(v.items(), key=lambda kv: kv[1])[0] for col, v in votes.items()}
    # Relay-only colleges: match the cut name against our college names
    norm = lambda t: ''.join(ch for ch in t.lower().replace('&', 'and') if ch.isalnum())
    colleges = q(a.db, "select json_agg(json_build_object('code', code, 'name', name)) from colleges")

    def college_of(col):
        if col in vendor_college:
            return vendor_college[col]
        hits = [c['code'] for c in colleges if norm(c['name']).startswith(norm(col)) or norm(c['name'].replace('.', '')).startswith(norm(col))]
        return hits[0] if len(hits) == 1 else None
    team_colleges = {int(k): v for k, v in extras.get('team_colleges', {}).items()}

    report, errors, sql = [], [], []
    for ev in events:
        de = db_events[ev['code']]
        items = de['items'] or []
        if not items:
            errors.append(f"{ev['code']}: not on the schedule")
            continue
        first = min(items, key=lambda i: (STAGE_RANK.get(i['stage'], 9), str(i['date']), str(i['time'])))
        stage = first['stage']
        existing = [h for h in (de['heats'] or []) if h['stage'] == stage]
        if existing:
            started = [h for h in existing if h['status'] != 'SCHEDULED' or not h['premade']]
            if started or not a.replace:
                errors.append(f"{ev['code']}: {stage} already has {len(existing)} heat(s){' (started / not premade)' if started else ''} — use --replace to redo premade heats")
                continue
        relay = de['category'] == 'relay'
        groups = [dict(g, entries=list(g['entries'])) for g in ev['groups']]
        for add in extras.get('add', []):
            if add['event'] != ev['code']:
                continue
            g = next((x for x in groups if x['number'] == add['group']), None)
            if g is None:
                g = {'kind': 'Heat', 'number': add['group'], 'entries': []}
                groups.append(g)
            # replaces a line of the sheet with no bib printed at the same position
            g['entries'] = [x for x in g['entries'] if not (x[0] == add['order'] and x[2] is None)]
            g['entries'].append((add['order'], add.get('name', ''), add.get('bib', -1), add.get('college', '')))

        teams = {}
        if relay:
            for t in q(a.db, f"""select coalesce(json_agg(json_build_object('id', rt.id, 'college', c.code, 'pay', s.payment_status, 'members', (select count(*) from relay_members rm where rm.relay_team_id = rt.id))), '[]')
                                from relay_teams rt join squads s on s.id = rt.squad_id join colleges c on c.id = s.college_id
                                where rt.event_id = {lit(de['id'])}"""):
                teams.setdefault(t['college'], []).append(t)

        seen = set()
        rows = []  # (group, order, profile_id, relay_team_id, label)
        for g in groups:
            orders = set()
            for (order, name, bib, col) in g['entries']:
                where = f"{ev['code']} {g['kind'].lower()} {g['number']} #{order}"
                if bib is None:
                    errors.append(f"{where}: no bib on the sheet ({name}, {col}) — add it in the extras")
                    continue
                if order in orders:
                    errors.append(f'{where}: position used twice')
                orders.add(order)
                if relay:
                    code = team_colleges.get(bib) or (col if col and col.isupper() and ' ' not in col else college_of(col))
                    if not code:
                        errors.append(f"{where}: team {bib} '{col}' — college not recognised")
                        continue
                    ts = teams.get(code, [])
                    if len(ts) != 1:
                        errors.append(f"{where}: team {bib} -> {code}: {len(ts)} teams in the database")
                        continue
                    t = ts[0]
                    if t['id'] in seen:
                        errors.append(f'{where}: team {code} listed twice')
                    seen.add(t['id'])
                    if t['pay'] != 'VERIFIED':
                        report.append(f'  ! {where}: {code} payment {t["pay"]}')
                    rows.append((g['number'], order, None, t['id'], f'{code} team'))
                else:
                    p = people.get(bib)
                    if not p:
                        errors.append(f"{where}: bib {bib} ({name}) not found")
                        continue
                    if p['id'] in seen:
                        errors.append(f"{where}: bib {bib} listed twice")
                    seen.add(p['id'])
                    kinds = [r['kind'] for r in (p['regs'] or []) if r['event'] == de['id']]
                    if not any(k in ('regular', 'half_marathon') for k in kinds):
                        report.append(f"  ! {where}: bib {bib} {p['name']} ({p['college']}) is NOT entered in this event ({kinds or 'no entry'})")
                    if col and vendor_college.get(col) and vendor_college[col] != p['college']:
                        report.append(f"  ~ {where}: bib {bib} college on sheet '{col}' vs {p['college']}")
                    rows.append((g['number'], order, p['id'], None, f"{bib} {p['name']}"))

        # Entered in the event but not on the start list
        if relay:
            not_listed = [t['college'] for ts in teams.values() for t in ts if t['id'] not in seen and t['pay'] == 'VERIFIED' and t['members'] >= 4]
        else:
            not_listed = [f"{p['bib']} {p['name']} ({p['college']})" for p in people.values()
                          if p['id'] not in seen and p['pay'] == 'VERIFIED' and p['acc'] not in ('WITHDRAWN', 'WITHDrAWN')
                          and any(r['event'] == de['id'] and r['kind'] in ('regular', 'half_marathon') for r in (p['regs'] or []))]
        report.append(f"{ev['code']:9} {stage:6} {len(groups):2} {groups[0]['kind'].lower()}(s), {len(rows)} entries"
                      + (f"; entered but NOT on the list: {', '.join(not_listed)}" if not_listed else ''))

        if existing:
            sql.append(f"delete from heats where id in ({','.join(lit(h['id']) for h in existing)});")
        for g in sorted(groups, key=lambda x: x['number']):
            sql.append(f"insert into heats (event_id, stage, heat_number, status, schedule_item_id, premade) values "
                       f"({lit(de['id'])}, {lit(stage)}, {g['number']}, 'SCHEDULED', {lit(first['id'])}, true);")
            vals = [f"((select id from heats where event_id = {lit(de['id'])} and stage = {lit(stage)} and heat_number = {g['number']}), "
                    f"{lit(pid) if pid else 'null'}, {lit(tid) if tid else 'null'}, {order})"
                    for (gn, order, pid, tid, _) in rows if gn == g['number']]
            if vals:
                sql.append('insert into heat_athletes (heat_id, profile_id, relay_team_id, lane_number) values\n  ' + ',\n  '.join(vals) + ';')

    print('\n'.join(report))
    if errors:
        print('\nERRORS (nothing written):\n  ' + '\n  '.join(errors))
        sys.exit(1)
    if not a.apply:
        print('\nChecked only. Run again with --apply to write.')
        return
    script = 'begin;\n' + '\n'.join(sql) + '\ncommit;\n'
    psql(a.db, ['-q'], input=script)
    print('\nWritten.')


if __name__ == '__main__':
    main()
