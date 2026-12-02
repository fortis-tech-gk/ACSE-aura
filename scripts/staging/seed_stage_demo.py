#!/usr/bin/env python3
"""
ADDITIVE staging seed: one fictional college per lifecycle stage, so every stage of the meet can be
shown live without touching any existing staging data (the App Store / Google review data stays as is).

    python3 scripts/staging/seed_stage_demo.py --yes-staging            # create (refuses if already there)
    python3 scripts/staging/seed_stage_demo.py --yes-staging --remove   # delete ONLY the S1..S7 demo colleges

Creates colleges coded S1REG S2DUE S3VRF S4REJ S5BIB S6ACC S7RACE (men's + women's squads each), all with the
same PED passphrase as the existing demo colleges (hash copied from KVIT-M). Never updates, deletes or
renumbers any existing row. Staging only: refuses production.

  S1REG   registration: men squad unlocked (late entry open) -> add athletes live; women squad locked
  S2DUE   roster done, no payment -> shows the fee + Rs 1000 late fine; submit a UTR + receipt live
  S3VRF   payment SUBMITTED (incl. fine) -> finance desk verifies live
  S4REJ   payment REJECTED -> PED sees the reason and pays again
  S5BIB   fees VERIFIED, roster locked, NO bibs -> admin "generate bibs" live
  S6ACC   VERIFIED + bibs, NOT accredited -> accreditation desk / athletes app / hostel / food
  S7RACE  VERIFIED + bibs + accredited + hostel, entered ONLY in events nobody has drawn yet
          (Hammer, Pole Vault, 200m W, 4x400m) -> heat draw, call room, referee, results, points
"""
import os, re, sys, uuid, random, subprocess, datetime as dt

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'docs/private/logins/staging-demo-stages.stag.md')


def read_env(path):
    env = {}
    for line in open(path):
        m = re.match(r'^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$', line)
        if m:
            env[m.group(1)] = m.group(2).strip('"').strip("'")
    return env


env = read_env(os.path.join(ROOT, 'frontend/web/.env.stag'))
prod = read_env(os.path.join(ROOT, 'frontend/web/.env.local'))
URL, DB = env['NEXT_PUBLIC_SUPABASE_URL'], env['SUPABASE_DB_URL']
ref = lambda u: re.search(r'([a-z0-9]{20})', u or '').group(1)
if '--yes-staging' not in sys.argv or ref(URL) not in DB or ref(URL) == ref(prod.get('NEXT_PUBLIC_SUPABASE_URL', '')):
    sys.exit('Refusing: needs --yes-staging and a staging DB different from production.')

CODES = ['S1REG', 'S2DUE', 'S3VRF', 'S4REJ', 'S5BIB', 'S6ACC', 'S7RACE']


def psql(sql):
    r = subprocess.run(['psql', DB, '-q', '-v', 'ON_ERROR_STOP=1', '-At'], input=sql, text=True, capture_output=True)
    if r.returncode:
        sys.stderr.write(r.stderr[-3000:])
        sys.exit('SQL failed')
    return r.stdout


def q(v):
    if v is None: return 'NULL'
    if isinstance(v, bool): return 'TRUE' if v else 'FALSE'
    if isinstance(v, (int, float)): return str(v)
    return "'" + str(v).replace("'", "''") + "'"


codes_sql = ','.join(q(c) for c in CODES)

if '--remove' in sys.argv:
    # Only ever touches the demo colleges above; --only S1REG,S2DUE limits it further
    if '--only' in sys.argv:
        CODES = [c for c in sys.argv[sys.argv.index('--only') + 1].split(',') if c in CODES]
        codes_sql = ','.join(q(c) for c in CODES)
    psql(f"""
    BEGIN;
    CREATE TEMP TABLE _sq AS SELECT s.id FROM squads s JOIN colleges c ON c.id=s.college_id WHERE c.code IN ({codes_sql});
    CREATE TEMP TABLE _pr AS SELECT id FROM profiles WHERE squad_id IN (SELECT id FROM _sq);
    DELETE FROM team_points WHERE squad_id IN (SELECT id FROM _sq);
    DELETE FROM heat_athletes WHERE profile_id IN (SELECT id FROM _pr);
    DELETE FROM registrations WHERE profile_id IN (SELECT id FROM _pr);
    DELETE FROM colleges WHERE code IN ({codes_sql});
    COMMIT;""")
    print('Removed demo colleges:', ', '.join(CODES))
    sys.exit()

if psql(f"select count(*) from colleges where code in ({codes_sql})").strip() != '0':
    sys.exit('Demo stage colleges already exist. Use --remove first.')

rnd = random.Random(777)
events = {c: (i, cat) for i, c, cat in (l.split('|') for l in psql('select id, code, category from events').split())}
pass_hash = psql("select passphrase_hash from squads where squad_code='KVIT-M'").strip()
photos = [p for p in psql("select distinct photo_url from profiles where photo_url is not null limit 8").split()]
receipt = f'{URL}/storage/v1/object/public/payment-proofs/demo/receipt.png'
usn_n = 0

_VD = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],
       [5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]]
_VP = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],
       [9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]]
_VINV = [0,4,3,2,1,5,6,7,8,9]


def aadhaar(first11):
    c = 0
    for i, d in enumerate(reversed(first11)):
        c = _VD[c][_VP[(i + 1) % 8][int(d)]]
    return first11 + str(_VINV[c])


MEN = ['Aditya', 'Bharath', 'Chetan', 'Dhruva', 'Eshwar', 'Farhan', 'Girish', 'Hemanth', 'Ishaan', 'Jagadish', 'Kushal', 'Lohith']
WOMEN = ['Aparna', 'Bhoomika', 'Charitha', 'Dhanya', 'Esha', 'Fathima', 'Gayathri', 'Hamsa', 'Indu', 'Jhansi', 'Kruthi', 'Lakshmi']
SURN = ['Gowda', 'Hegde', 'Rao', 'Shetty', 'Patil', 'Kulkarni', 'Naik', 'Bhat', 'Reddy', 'Desai', 'Kamath', 'Joshi']
BLOOD = ['O+', 'B+', 'A+', 'AB+', 'O-', 'B-', 'A-']

# Events that are already finished on staging: harmless for fee / roster / accreditation stages
SAFE = ['5000M', '10000M', 'TJ', 'JT', 'SP', 'DT', 'HJ', '400H']


def evcode(base, g):
    return f'{base}-{g}'


sql, reg_sql = ['BEGIN;'], []
guide, roster = [], {}   # roster[code] = list of (name, bib placeholder, dob, gender)
fees = {}                # squad id -> fee without fine
cids, sids = {}, {}
used_names = set()


def add_college(code, name, region):
    cid = str(uuid.uuid4()); cids[code] = cid
    sql.append(f"INSERT INTO colleges (id, name, code, district, region, principal_name) VALUES ({q(cid)}, {q(name)}, {q(code)}, 'Bengaluru Urban', {q(region)}, 'Dr. Demo Principal');")


def add_squad(code, g, locked=True, late_open=False, status='DRAFT'):
    sid = str(uuid.uuid4()); sids[(code, g)] = sid
    gname = 'men' if g == 'M' else 'women'
    sql.append(f"INSERT INTO squads (id, college_id, gender, squad_code, passphrase_hash, ped_name, ped_phone, ped_email, roster_locked, late_entry_open, payment_status) VALUES "
               f"({q(sid)}, {q(cids[code])}, {q(gname)}, {q(code + '-' + g)}, {q(pass_hash)}, {q('Demo PED ' + code)}, '9876500000', {q(code.lower() + '.ped@demo.example')}, {q(locked)}, {q(late_open)}, {q(status)});")
    fees[sid] = 0
    return sid


def add_athlete(code, g, sid, i, regs, accredited=False, reserve=None, relay=None):
    """regs: list of base event codes (regular); relay: '4X400M' | None; reserve: base code | None."""
    global usn_n
    pid = str(uuid.uuid4()); usn_n += 1
    while True:
        nm = f"{rnd.choice(MEN if g == 'M' else WOMEN)} {rnd.choice(SURN)}"
        if nm not in used_names: used_names.add(nm); break
    dob = dt.date(2003, 1, 1) + dt.timedelta(days=rnd.randint(0, 3 * 365))
    acc = "'ACCREDITED', now()" if accredited else "'REGISTERED', NULL"
    sql.append(f"INSERT INTO profiles (id, squad_id, sslc_name, usn, semester, blood_group, college_joining_date, sem_start_date, aadhaar_number, photo_url, accreditation_status, accredited_at, date_of_birth, phone) VALUES "
               f"({q(pid)}, {q(sid)}, {q(nm.upper())}, {q(f'DEMO{code}{g}{i:02d}')}, {rnd.choice([3, 5, 7])}, {q(rnd.choice(BLOOD))}, '2022-08-16', '2026-08-01', "
               f"{q(aadhaar(str(rnd.randint(2, 9)) + str(rnd.randint(10**9, 10**10 - 1))))}, {q(rnd.choice(photos))}, {acc}, {q(dob.isoformat())}, {q('9' + str(rnd.randint(10**8, 10**9 - 1)))});")
    for e in regs:
        reg_sql.append(f"INSERT INTO registrations (profile_id, event_id, kind) VALUES ({q(pid)}, {q(events[evcode(e, g)][0])}, 'regular');")
        fees[sid] += 100
    if reserve:
        reg_sql.append(f"INSERT INTO registrations (profile_id, event_id, kind) VALUES ({q(pid)}, {q(events[evcode(reserve, g)][0])}, 'reserve');")
    if relay:
        reg_sql.append(f"INSERT INTO registrations (profile_id, event_id, kind) VALUES ({q(pid)}, {q(events[relay + '-' + g][0])}, 'relay');")
    roster.setdefault(code, []).append((nm.upper(), pid, dob, g))
    return pid


def safe_roster(code, g, sid, n):
    """n athletes with 2 safe events each (max 2 per event per squad)."""
    slots = [e for e in SAFE for _ in range(2)]
    rnd.shuffle(slots)
    for i in range(n):
        a, b = slots[i], slots[i + 8]
        if a == b: b = next(x for x in SAFE if x != a and slots.count(x) > 0 and x != a)
        add_athlete(code, g, sid, i + 1, [a, b] if a != b else [a])
    # relay: first 4 athletes of the squad nominated for 4x400m so the relay fee shows (one per athlete, filled after)


def finish_relay_fee(sid, members):
    fees[sid] += 100 * min(members, 4)


# --------------------------------------------------------------------------------------------
# S1 registration: men unlocked (late entry), women locked
add_college('S1REG', 'Stage 1 Registration Demo College', 'Central Bengaluru')
s = add_squad('S1REG', 'M', locked=False, late_open=True); safe_roster('S1REG', 'M', s, 3)
s = add_squad('S1REG', 'W', locked=True); safe_roster('S1REG', 'W', s, 2)

# S2 payment due: roster done, nothing paid
add_college('S2DUE', 'Stage 2 Payment Due Demo College', 'Mysuru')
for g in 'MW':
    s = add_squad('S2DUE', g); safe_roster('S2DUE', g, s, 5)

# S3 awaiting verification / S4 rejected
for code, name, reg in (('S3VRF', 'Stage 3 Awaiting Verification Demo College', 'Belagavi'), ('S4REJ', 'Stage 4 Payment Rejected Demo College', 'Kalaburagi')):
    add_college(code, name, reg)
    for g in 'MW':
        s = add_squad(code, g, status='SUBMITTED' if code == 'S3VRF' else 'REJECTED'); safe_roster(code, g, s, 4)

# S5 verified, no bibs  /  S6 verified + bibs, not accredited (S6 is created first so the bib run numbers it, not S5)
add_college('S6ACC', 'Stage 6 Accreditation Demo College', 'Central Bengaluru')
for g in 'MW':
    s = add_squad('S6ACC', g, status='VERIFIED'); safe_roster('S6ACC', g, s, 6)

# S7 race day: accredited, only entered in events nobody has drawn yet
add_college('S7RACE', 'Stage 7 Race Day Demo College', 'Central Bengaluru')
for g in 'MW':
    s = add_squad('S7RACE', g, status='VERIFIED')
    add_athlete('S7RACE', g, s, 1, ['HT', 'PV'], accredited=True, reserve='200M' if g == 'W' else None, relay='4X400M')
    add_athlete('S7RACE', g, s, 2, ['HT', 'PV'], accredited=True, relay='4X400M')
    if g == 'W':
        add_athlete('S7RACE', g, s, 3, ['200M'], accredited=True, relay='4X400M')
        add_athlete('S7RACE', g, s, 4, ['200M'], accredited=True, relay='4X400M')
    else:
        add_athlete('S7RACE', g, s, 3, [], accredited=True, relay='4X400M')
        add_athlete('S7RACE', g, s, 4, [], accredited=True, relay='4X400M')
    add_athlete('S7RACE', g, s, 5, [], accredited=True, relay='4X400M')
    add_athlete('S7RACE', g, s, 6, [], accredited=True, relay='4X400M')
    finish_relay_fee(s, 6)

# relay fee for S1..S6: first four athletes nominated to 4x400m
# (done below, after the rows exist, by adding relay registrations for the first 4 profiles of each squad)
for code in ('S1REG', 'S2DUE', 'S3VRF', 'S4REJ', 'S6ACC'):
    for g in 'MW':
        sid = sids[(code, g)]
        pids = [p for (_, p, _, gg) in roster[code] if gg == g][:4]
        for p in pids:
            reg_sql.append(f"INSERT INTO registrations (profile_id, event_id, kind) VALUES ({q(p)}, {q(events['4X400M-' + g][0])}, 'relay');")
        finish_relay_fee(sid, len(pids))

sql.append('COMMIT;')
psql('\n'.join(sql))

rej = []
blocks = [f"DO $$ BEGIN {x} EXCEPTION WHEN others THEN RAISE NOTICE 'REJECT: %', SQLERRM; END $$;" for x in reg_sql]
r = subprocess.run(['psql', DB, '-q', '-At'], input='\n'.join(blocks), text=True, capture_output=True)
rej = [l.split('REJECT: ', 1)[1] for l in r.stderr.splitlines() if 'REJECT: ' in l]
print(f'registrations attempted={len(reg_sql)} rejected={len(rej)}')
for m in sorted(set(rej))[:10]:
    print('  REJECT', m[:160])

# Money. Fine applies to a college with no payment before 30 Nov 00:00 IST that wasn't fully paid then.
college_fee = {c: sum(fees[sids[(c, g)]] for g in 'MW') for c in CODES if (c, 'M') in sids}
BEFORE = "timestamptz '2026-11-28 12:00+05:30'"
pay = []


def payment(code, status, amount, utr, created=None, reason=None, received=None):
    sid = sids[(code, 'M')]
    pay.append(f"INSERT INTO payments (squad_id, amount_submitted, amount_expected, amount_received, utr_number, screenshot_url, status, rejection_reason, verified_at, created_at) VALUES "
               f"({q(sid)}, {amount}, {amount}, {q(received)}, {q(utr)}, {q(receipt)}, {q(status)}, {q(reason)}, {'now()' if status == 'VERIFIED' else 'NULL'}, {created or 'now()'});")


payment('S3VRF', 'SUBMITTED', college_fee['S3VRF'] + 1000, 'DEMOS3UTR000001')
payment('S4REJ', 'REJECTED', college_fee['S4REJ'] + 1000, 'DEMOS4UTR000001', reason='UTR not found in the host bank statement. Check the number and pay again.')
for code in ('S5BIB', 'S6ACC', 'S7RACE'):
    pass
# S6 / S7 paid in time (before the cutoff) -> never fined; fee snapshot records it
for code in ('S6ACC', 'S7RACE'):
    payment(code, 'VERIFIED', college_fee[code], f'DEMO{code}UTR01', created=BEFORE, received=college_fee[code])
    pay.append(f"INSERT INTO fee_snapshots (college_id, college_code, entry_fee, paid_verified, paid_total, fully_paid, taken_at) VALUES "
               f"({q(cids[code])}, {q(code)}, {college_fee[code]}, {college_fee[code]}, {college_fee[code]}, TRUE, {BEFORE});")
# Statuses: the trigger on payments recalculates, so set final values explicitly afterwards
allsq = lambda c: ','.join(q(sids[(c, g)]) for g in 'MW')
pay.append(f"UPDATE squads SET payment_status='SUBMITTED' WHERE id IN ({allsq('S3VRF')});")
pay.append(f"UPDATE squads SET payment_status='REJECTED' WHERE id IN ({allsq('S4REJ')});")
pay.append(f"UPDATE squads SET payment_status='VERIFIED', roster_locked=TRUE WHERE id IN ({allsq('S6ACC')},{allsq('S7RACE')});")
psql('\n'.join(pay))

# Bibs for S6 / S7 only so far (function numbers every VERIFIED+locked squad without bibs, so S5 does not exist yet)
print(psql('SELECT close_registration_and_generate_bids();')[:400])

# S5 created AFTER the bib run: verified, locked, no bibs -> the admin generates them live
sql, reg_sql, fees = ['BEGIN;'], [], {}
add_college('S5BIB', 'Stage 5 Bib Generation Demo College', 'Mysuru')
for g in 'MW':
    s = add_squad('S5BIB', g, status='VERIFIED'); safe_roster('S5BIB', g, s, 5)
    for p in [p for (_, p, _, gg) in roster['S5BIB'] if gg == g][:4]:
        reg_sql.append(f"INSERT INTO registrations (profile_id, event_id, kind) VALUES ({q(p)}, {q(events['4X400M-' + g][0])}, 'relay');")
    finish_relay_fee(s, 4)
sql.append('COMMIT;')
psql('\n'.join(sql))
blocks = [f"DO $$ BEGIN {x} EXCEPTION WHEN others THEN RAISE NOTICE 'REJECT: %', SQLERRM; END $$;" for x in reg_sql]
subprocess.run(['psql', DB, '-q', '-At'], input='\n'.join(blocks), text=True, capture_output=True)
fee5 = sum(fees[sids[('S5BIB', g)]] for g in 'MW')
psql(f"INSERT INTO payments (squad_id, amount_submitted, amount_expected, amount_received, utr_number, screenshot_url, status, verified_at, created_at) VALUES "
     f"({q(sids[('S5BIB', 'M')])}, {fee5}, {fee5}, {fee5}, 'DEMOS5UTR000001', {q(receipt)}, 'VERIFIED', now(), {BEFORE});"
     f"INSERT INTO fee_snapshots (college_id, college_code, entry_fee, paid_verified, paid_total, fully_paid, taken_at) VALUES ({q(cids['S5BIB'])}, 'S5BIB', {fee5}, {fee5}, {fee5}, TRUE, {BEFORE});"
     f"UPDATE squads SET payment_status='VERIFIED', roster_locked=TRUE WHERE id IN ({allsq('S5BIB')});")

# Hostels for the accreditation / race-day colleges (existing hostels with free beds; no existing row changes)
psql(f"""
INSERT INTO hostel_allocations (hostel_id, squad_id, room_range, notes)
SELECT (SELECT id FROM hostels WHERE name = CASE s.gender WHEN 'men' THEN 'Krishna Men''s Hostel' ELSE 'Godavari Women''s Hostel' END),
       s.id, 'DEMO', 'Stage demo'
FROM squads s JOIN colleges c ON c.id = s.college_id WHERE c.code IN ('S6ACC','S7RACE');
""")

# ---- Guide data
rows = psql(f"""select c.code, s.gender, p.sslc_name, p.bid_number, p.date_of_birth, p.accreditation_status
  from profiles p join squads s on s.id=p.squad_id join colleges c on c.id=s.college_id
  where c.code in ({codes_sql}) order by c.code, s.gender, p.bid_number nulls last, p.sslc_name""")
st = psql(f"""select c.code, s.squad_code, s.payment_status, s.roster_locked, s.late_entry_open,
  (select count(*) from profiles p where p.squad_id=s.id), (select count(*) from profiles p where p.squad_id=s.id and p.bid_number is not null)
  from squads s join colleges c on c.id=s.college_id where c.code in ({codes_sql}) order by c.code, s.gender""")
print(st)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as f:
    f.write('# AURA 2026 - staging stage demo colleges (S1..S7)\n\nGenerated by `scripts/staging/seed_stage_demo.py` on %s. Staging only, fictional.\n\n' % dt.datetime.now().strftime('%d %b %Y %H:%M'))
    f.write('PED passphrase for every squad below: same as the existing demo colleges (`cheetah-hurdle-133` at the last reseed).\n\n')
    f.write('## Squads\n| College | Squad | Payment | Locked | Late entry | Athletes | With bib |\n|---|---|---|---|---|---|---|\n')
    for l in st.strip().splitlines():
        f.write('| ' + ' | '.join(l.split('|')) + ' |\n')
    f.write('\n## Athletes (athletes app login = bib + date of birth)\n| College | Div | Name | Bib | DOB | Status |\n|---|---|---|---|---|---|\n')
    for l in rows.strip().splitlines():
        f.write('| ' + ' | '.join(l.split('|')) + ' |\n')
print('Guide written to', OUT)
