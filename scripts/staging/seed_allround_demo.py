#!/usr/bin/env python3
"""ADDITIVE staging seed: a fresh sprint event "100m Men (Demo)" (code LJ3-M) with 40 accredited, fee-verified men
from 20 demo colleges (H01DM..H20DM, 2 per college = the quota). Nobody has scanned in the call room.
The real 100m Men (finished, with results) is not touched.

    python3 scripts/staging/seed_100m_demo.py --yes-staging            # create
    python3 scripts/staging/seed_100m_demo.py --yes-staging --remove   # delete the demo colleges + event (only these)
"""
import os, re, sys, uuid, random, subprocess, datetime as dt
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
def read_env(p): return {m.group(1): m.group(2).strip('"\'') for l in open(p) if (m := re.match(r'^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$', l))}
env, prod = read_env(os.path.join(ROOT, 'frontend/web/.env.stag')), read_env(os.path.join(ROOT, 'frontend/web/.env.local'))
URL, DB = env['NEXT_PUBLIC_SUPABASE_URL'], env['SUPABASE_DB_URL']
ref = lambda u: re.search(r'([a-z0-9]{20})', u or '').group(1)
if '--yes-staging' not in sys.argv or ref(URL) not in DB or ref(URL) == ref(prod.get('NEXT_PUBLIC_SUPABASE_URL', '')):
    sys.exit('Refusing: needs --yes-staging and a staging DB different from production.')
def psql(sql):
    r = subprocess.run(['psql', DB, '-q', '-v', 'ON_ERROR_STOP=1', '-At'], input=sql, text=True, capture_output=True)
    if r.returncode: sys.stderr.write(r.stderr[-2500:]); sys.exit('SQL failed')
    return r.stdout
def q(v): return 'NULL' if v is None else ("'" + str(v).replace("'", "''") + "'")
CODES = [f"H{i}DM" for i in range(71, 76)]
codes_sql = ','.join(q(c) for c in CODES)
EV = "('LJ3-M','SP3-M','LJ3-W','SP3-W')"
if '--remove' in sys.argv:
    psql(f"""BEGIN;
    CREATE TEMP TABLE _pr AS SELECT p.id FROM profiles p JOIN squads s ON s.id=p.squad_id JOIN colleges c ON c.id=s.college_id WHERE c.code IN ({codes_sql});
    DELETE FROM team_points WHERE event_id IN (SELECT id FROM events WHERE code IN {EV});
    DELETE FROM heats WHERE event_id IN (SELECT id FROM events WHERE code IN {EV});
    DELETE FROM roll_calls WHERE event_id IN (SELECT id FROM events WHERE code IN {EV});
    DELETE FROM registrations WHERE profile_id IN (SELECT id FROM _pr);
    DELETE FROM schedule_items WHERE event_id IN (SELECT id FROM events WHERE code IN {EV});
    DELETE FROM colleges WHERE code IN ({codes_sql});
    DELETE FROM wa_scoring_coefficients WHERE event_code IN {EV};
    DELETE FROM events WHERE code IN {EV};
    COMMIT;"""); print('removed'); sys.exit()
if psql("select count(*) from events where code in " + EV).strip() != '0': sys.exit('already exists; use --remove first')

_VD=[[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]]
_VP=[[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]]
_VINV=[0,4,3,2,1,5,6,7,8,9]
def aadhaar(f):
    c = 0
    for i, d in enumerate(reversed(f)): c = _VD[c][_VP[(i + 1) % 8][int(d)]]
    return f + str(_VINV[c])
rnd = random.Random(600)
EVENTS = [('LJ3-M', 'Long Jump Men (All-rounder Demo)', 'men', 'field_horizontal_jump', 'LJ-M'), ('SP3-M', 'Shot Put Men (All-rounder Demo)', 'men', 'field_throw', 'SP-M'),
          ('LJ3-W', 'Long Jump Women (All-rounder Demo)', 'women', 'field_horizontal_jump', 'LJ-W'), ('SP3-W', 'Shot Put Women (All-rounder Demo)', 'women', 'field_throw', 'SP-W')]
MEN = ['Rohit','Sachin','Tarun','Uday','Vikas','Yash','Arnav','Dev','Kabir','Neel']
WOMEN = ['Aditi','Bhavana','Charu','Disha','Eshani','Gauri','Hiya','Ira','Jiya','Kiara']
SURN = ['Gowda','Hegde','Rao','Shetty','Patil','Kulkarni','Naik','Bhat','Reddy','Desai']
pass_hash = psql("select passphrase_hash from squads where squad_code='KVIT-M'").strip()
photos = psql("select distinct photo_url from profiles where photo_url is not null limit 8").split()
receipt = f'{URL}/storage/v1/object/public/payment-proofs/demo/receipt.png'
BEFORE = "timestamptz '2026-11-28 12:00+05:30'"
sql = ['BEGIN;']
evid = {}
for code, name, g, cat, wa in EVENTS:
    evid[code] = str(uuid.uuid4())
    sql.append(f"INSERT INTO events (id, name, code, gender, category, measurement_unit, start_type, has_rounds, is_multi_attempt) VALUES ({q(evid[code])}, {q(name)}, {q(code)}, {q(g)}, {q(cat)}, 'metres', 'mass', FALSE, TRUE);")
    sess = psql("select session_id from schedule_items si join events e on e.id=si.event_id where e.code='LJ-M' and si.stage='FINAL'").strip()
    sql.append(f"INSERT INTO schedule_items (session_id, event_id, stage, scheduled_time, estimated_duration_min, call_room_time) VALUES ({q(sess)}, {q(evid[code])}, 'FINAL', '18:30', 60, '18:00');")
    sql.append(f"INSERT INTO wa_scoring_coefficients (event_code, wa_event, mark_unit, a, b, c, edition) SELECT {q(code)}, wa_event, mark_unit, a, b, c, edition FROM wa_scoring_coefficients WHERE event_code={q(wa)} ON CONFLICT (event_code) DO NOTHING;")
reg, pay, used = [], [], set()
n = 0
for ci in range(71, 76):
    code = f'H{ci}DM'
    cid, sm, sw = (str(uuid.uuid4()) for _ in range(3))
    sql.append(f"INSERT INTO colleges (id, name, code, district, region, principal_name) VALUES ({q(cid)}, 'All-rounder Demo College {ci}', {q(code)}, 'Bengaluru Urban', 'Central Bengaluru', 'Dr. Demo');")
    for gid, g in ((sm, 'men'), (sw, 'women')):
        sql.append(f"INSERT INTO squads (id, college_id, gender, squad_code, passphrase_hash, ped_name, ped_phone, roster_locked, payment_status) VALUES ({q(gid)}, {q(cid)}, {q(g)}, {q(code + '-' + g[0].upper())}, {q(pass_hash)}, 'Demo PED', '9876500000', FALSE, 'DRAFT');")
        for k in range(2):
            n += 1; pid = str(uuid.uuid4())
            while True:
                nm = f"{rnd.choice(MEN if g == 'men' else WOMEN)} {rnd.choice(SURN)}".upper()
                if nm not in used: used.add(nm); break
            dob = dt.date(2003, 1, 1) + dt.timedelta(days=rnd.randint(0, 1000))
            sql.append(f"INSERT INTO profiles (id, squad_id, sslc_name, usn, semester, blood_group, college_joining_date, sem_start_date, aadhaar_number, photo_url, accreditation_status, accredited_at, date_of_birth, phone) VALUES "
                       f"({q(pid)}, {q(gid)}, {q(nm)}, {q(f'DEMOAR{n:03d}')}, 5, 'O+', '2022-08-16', '2026-08-01', {q(aadhaar(str(rnd.randint(2, 9)) + str(rnd.randint(10**9, 10**10 - 1))))}, {q(rnd.choice(photos))}, 'ACCREDITED', now(), {q(dob.isoformat())}, {q('9' + str(rnd.randint(10**8, 10**9 - 1)))});")
            for c2, _, gg, _, _ in EVENTS:
                if gg == g: reg.append(f"INSERT INTO registrations (profile_id, event_id, kind) VALUES ({q(pid)}, {q(evid[c2])}, 'regular');")
    pay.append(f"INSERT INTO payments (squad_id, amount_submitted, amount_expected, amount_received, utr_number, screenshot_url, status, verified_at, created_at) VALUES ({q(sm)}, 800, 800, 800, {q('DEMOARUTR' + code)}, {q(receipt)}, 'VERIFIED', now(), {BEFORE});")
    pay.append(f"INSERT INTO fee_snapshots (college_id, college_code, entry_fee, paid_verified, paid_total, fully_paid, taken_at) VALUES ({q(cid)}, {q(code)}, 800, 800, 800, TRUE, {BEFORE});")
    pay.append(f"UPDATE squads SET payment_status='VERIFIED', roster_locked=TRUE WHERE college_id={q(cid)};")
sql.append('COMMIT;')
psql('\n'.join(sql))
blocks = [f"DO $$ BEGIN {x} EXCEPTION WHEN others THEN RAISE NOTICE 'REJECT: %', SQLERRM; END $$;" for x in reg]
r = subprocess.run(['psql', DB, '-q', '-At'], input='\n'.join(blocks), text=True, capture_output=True)
print('registration rejects:', [l for l in r.stderr.splitlines() if 'REJECT' in l][:3])
psql('\n'.join(pay))
psql("UPDATE squads s SET payment_status='VERIFIED', roster_locked=TRUE FROM colleges c WHERE c.id=s.college_id AND c.code ~ '^H[0-9]{2}DM$' AND s.payment_status<>'VERIFIED'")
print(psql('SELECT close_registration_and_generate_bids();')[:160])
