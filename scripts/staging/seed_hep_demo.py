#!/usr/bin/env python3
"""ADDITIVE staging seed: a fresh sprint event "Heptathlon Women (Demo)" (code HEP2-W) with 40 accredited, fee-verified men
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
CODES = [f'H{i:02d}DM' for i in range(66, 71)]
codes_sql = ','.join(q(c) for c in CODES)
if '--remove' in sys.argv:
    psql(f"""BEGIN;
    CREATE TEMP TABLE _pr AS SELECT p.id FROM profiles p JOIN squads s ON s.id=p.squad_id JOIN colleges c ON c.id=s.college_id WHERE c.code IN ({codes_sql});
    DELETE FROM team_points WHERE event_id=(SELECT id FROM events WHERE code='HEP2-W');
    DELETE FROM heats WHERE event_id=(SELECT id FROM events WHERE code='HEP2-W');
    DELETE FROM roll_calls WHERE event_id=(SELECT id FROM events WHERE code='HEP2-W');
    DELETE FROM combined_disciplines WHERE event_code='HEP2-W';
    DELETE FROM registrations WHERE profile_id IN (SELECT id FROM _pr);
    DELETE FROM schedule_items WHERE event_id=(SELECT id FROM events WHERE code='HEP2-W');
    DELETE FROM colleges WHERE code IN ({codes_sql});
    DELETE FROM events WHERE code='HEP2-W';
    COMMIT;"""); print('removed'); sys.exit()
if psql("select count(*) from events where code='HEP2-W'").strip() != '0': sys.exit('already exists; use --remove first')

_VD=[[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]]
_VP=[[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]]
_VINV=[0,4,3,2,1,5,6,7,8,9]
def aadhaar(f):
    c = 0
    for i, d in enumerate(reversed(f)): c = _VD[c][_VP[(i + 1) % 8][int(d)]]
    return f + str(_VINV[c])
rnd = random.Random(500)
FIRST = ['Aishwarya','Bhavya','Chandana','Divya','Eesha','Fiza','Geetha','Harshitha','Ishita','Jyothi','Kavitha','Lasya','Manasa','Nandini','Ojaswini','Pallavi','Ramya','Sindhu','Trisha','Usha','Vaishnavi','Yamini','Zoya','Anusha','Bindhu','Chaitra','Deeksha','Ekta','Gagana','Hemalatha','Indira','Janani','Keerthi','Latha','Meenakshi','Navya','Pavithra','Rashmi','Sowmya','Varsha']
SURN = ['Gowda','Hegde','Rao','Shetty','Patil','Kulkarni','Naik','Bhat','Reddy','Desai','Kamath','Joshi']
REG = ['Central Bengaluru','North Bengaluru','South Bengaluru','Mysuru','Belagavi','Kalaburagi','Mangalore','Central Karnataka']
pass_hash = psql("select passphrase_hash from squads where squad_code='KVIT-M'").strip()
photos = psql("select distinct photo_url from profiles where photo_url is not null limit 8").split()
receipt = f'{URL}/storage/v1/object/public/payment-proofs/demo/receipt.png'
BEFORE = "timestamptz '2026-11-28 12:00+05:30'"
ev = str(uuid.uuid4())
sql = ['BEGIN;', f"INSERT INTO events (id, name, code, gender, category, measurement_unit, start_type, max_lanes, has_rounds, is_progressive_height, max_attempts_per_height) VALUES ({q(ev)}, 'Heptathlon Women (Demo)', 'HEP2-W', 'women', 'combined', 'points', 'mass', NULL, FALSE, FALSE, NULL);"]
sql.append("INSERT INTO combined_disciplines (event_code, seq, code, name, day, kind, unit, mark_scale, a, b, c, lo, hi) SELECT 'HEP2-W', seq, code, name, day, kind, unit, mark_scale, a, b, c, lo, hi FROM combined_disciplines WHERE event_code='HEP-W';")
sess = psql("select session_id from schedule_items si join events e on e.id=si.event_id where e.code='100M-M' and si.stage='HEATS'").strip()
sess_f = psql("select session_id from schedule_items si join events e on e.id=si.event_id where e.code='HEP-W' and si.stage='FINAL'").strip()
for st, t, cr, ss in (('FINAL', '18:00', '17:30', sess_f),):
    sql.append(f"INSERT INTO schedule_items (session_id, event_id, stage, scheduled_time, estimated_duration_min, call_room_time) VALUES ({q(ss)}, {q(ev)}, '{st}', '{t}', 20, '{cr}');")
reg, pay, names, n = [], [], set(), 0
for ci, code in enumerate(CODES, 1):
    cid, sid, wid = (str(uuid.uuid4()) for _ in range(3))
    sql.append(f"INSERT INTO colleges (id, name, code, district, region, principal_name) VALUES ({q(cid)}, 'Heptathlon Demo College {ci:02d}', {q(code)}, 'Bengaluru Urban', {q(REG[ci % 8])}, 'Dr. Demo');")
    for gid, g, st in ((sid, 'men', 'M'), (wid, 'women', 'W')):
        sql.append(f"INSERT INTO squads (id, college_id, gender, squad_code, passphrase_hash, ped_name, ped_phone, roster_locked, payment_status) VALUES ({q(gid)}, {q(cid)}, '{g}', {q(code + '-' + st)}, {q(pass_hash)}, 'Demo PED', '9876500000', FALSE, 'DRAFT');")
    for k in range(2):
        pid = str(uuid.uuid4()); n += 1
        while True:
            nm = f"{FIRST[(n - 1) % 40]}{' ' + str((n - 1) // 40 + 1) if False else ''} {rnd.choice(SURN)}".upper()
            if nm not in names: names.add(nm); break
        dob = dt.date(2003, 1, 1) + dt.timedelta(days=rnd.randint(0, 1000))
        sql.append(f"INSERT INTO profiles (id, squad_id, sslc_name, usn, semester, blood_group, college_joining_date, sem_start_date, aadhaar_number, photo_url, accreditation_status, accredited_at, date_of_birth, phone) VALUES "
                   f"({q(pid)}, {q(wid)}, {q(nm)}, {q(f'DEMOHP{n:03d}')}, 5, 'O+', '2022-08-16', '2026-08-01', {q(aadhaar(str(rnd.randint(2, 9)) + str(rnd.randint(10**9, 10**10 - 1))))}, {q(rnd.choice(photos))}, 'ACCREDITED', now(), {q(dob.isoformat())}, {q('9' + str(rnd.randint(10**8, 10**9 - 1)))});")
        reg.append(f"INSERT INTO registrations (profile_id, event_id, kind) VALUES ({q(pid)}, {q(ev)}, 'regular');")
    pay.append(f"INSERT INTO payments (squad_id, amount_submitted, amount_expected, amount_received, utr_number, screenshot_url, status, verified_at, created_at) VALUES ({q(sid)}, 200, 200, 200, {q('DEMOHPUTR%03d' % ci)}, {q(receipt)}, 'VERIFIED', now(), {BEFORE});")
    pay.append(f"INSERT INTO fee_snapshots (college_id, college_code, entry_fee, paid_verified, paid_total, fully_paid, taken_at) VALUES ({q(cid)}, {q(code)}, 200, 200, 200, TRUE, {BEFORE});")
    pay.append(f"UPDATE squads SET payment_status='VERIFIED', roster_locked=TRUE WHERE college_id={q(cid)};")
sql.append('COMMIT;')
psql('\n'.join(sql))
blocks = [f"DO $$ BEGIN {x} EXCEPTION WHEN others THEN RAISE NOTICE 'REJECT: %', SQLERRM; END $$;" for x in reg]
r = subprocess.run(['psql', DB, '-q', '-At'], input='\n'.join(blocks), text=True, capture_output=True)
print('registration rejects:', [l for l in r.stderr.splitlines() if 'REJECT' in l][:3])
psql('\n'.join(pay))
print(psql('SELECT close_registration_and_generate_bids();')[:200])
print(psql(f"select count(*), min(p.bid_number), max(p.bid_number), count(*) filter (where p.accreditation_status='ACCREDITED') from profiles p join squads s on s.id=p.squad_id join colleges c on c.id=s.college_id where c.code in ({codes_sql})"))
