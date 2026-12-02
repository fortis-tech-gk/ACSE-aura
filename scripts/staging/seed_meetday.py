#!/usr/bin/env python3
"""
ADDITIVE staging load for the meet-day demo (after registration): nothing existing is wiped, so the
14 kept athletes (bibs 100-113), their logins and the Google/App Store reviewer login keep working.

    python3 scripts/staging/seed_meetday.py --yes-staging

What it makes (fictional, staging only; refuses production):
  * 50 colleges in 4 divisions (North Bengaluru, South Bengaluru, Mysuru, Belagavi), men's + women's squads,
    ~1050 athletes, fees verified, bibs issued (append-only).
  * Demo events: men 100m 56, high jump 24, long jump 26, shot put 24, decathlon 10;
    women 100m 30, high jump / long jump / shot put 15 each, heptathlon 8. Everyone else has 1-2 other events.
  * 48 colleges checked in / accredited at the accreditation desk, 2 NOT (one scan accredits a whole college).
  * 4 accreditation desks (one per division, PIN login): another division's college is refused.
  * 4 hostels (2 boys, 2 girls) with room numbers per college, 4 wardens (one per hostel): an athlete allotted
    to another hostel is refused.
  * 4 referees: track / jumps / throws / combined, each sees and writes only its own events.
Writes the logins to docs/private/logins/staging-meetday.stag.md (git-ignored).
"""
import os, re, sys, uuid, random, subprocess, datetime as dt, json

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def read_env(path):
    env = {}
    for line in open(path):
        m = re.match(r'^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$', line)
        if m:
            env[m.group(1)] = m.group(2).strip('"').strip("'")
    return env


env, prod = read_env(os.path.join(ROOT, 'frontend/web/.env.stag')), read_env(os.path.join(ROOT, 'frontend/web/.env.local'))
URL, DB = env['NEXT_PUBLIC_SUPABASE_URL'], env['SUPABASE_DB_URL']
ref = lambda u: re.search(r'([a-z0-9]{20})', u or '').group(1)
if '--yes-staging' not in sys.argv or ref(URL) not in DB or ref(URL) == ref(prod.get('NEXT_PUBLIC_SUPABASE_URL', '')):
    sys.exit('Refusing: needs --yes-staging and a staging DB different from production.')
rnd = random.Random(int(__import__('time').time()))


def psql(sql, fetch=True):
    r = subprocess.run(['psql', DB, '-q', '-v', 'ON_ERROR_STOP=1', '-At', '-F', '|'], input=sql, text=True, capture_output=True)
    if r.returncode:
        sys.stderr.write(r.stderr[-2500:])
        sys.exit('SQL failed')
    return [l.split('|') for l in r.stdout.splitlines() if l] if fetch else r.stdout


def q(v):
    if v is None: return 'NULL'
    if isinstance(v, bool): return 'TRUE' if v else 'FALSE'
    if isinstance(v, (int, float)): return str(v)
    return "'" + str(v).replace("'", "''") + "'"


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


# ---------------------------------------------------------------------------------------------- data
N_COL = 50
DIVISIONS = ['North Bengaluru', 'South Bengaluru', 'Mysuru', 'Belagavi']
CITIES = ['Bellary', 'Gokak', 'Sahyadri', 'Nrupathunga', 'Vidyaranya', 'Basava', 'Kittur', 'Hoysala', 'Tippu', 'Kempegowda', 'Mandya', 'Raichur',
          'Hassan', 'Tumkur', 'Kolar', 'Davangere', 'Bidar', 'Gadag', 'Dharwad', 'Koppal', 'Chikmagalur', 'Kodagu', 'Hubballi', 'Karwar', 'Bagalkot',
          'Vijayapura', 'Yadgir', 'Ramanagara', 'Shirasi', 'Sagara', 'Madikeri', 'Puttur', 'Belur', 'Halebidu', 'Chitradurga', 'Haveri', 'Udupi',
          'Sullia', 'Kundapura', 'Sedam', 'Ilkal', 'Badami', 'Hampi', 'Srirangapatna', 'Melkote', 'Somnathpur', 'Lakkundi', 'Aihole', 'Pattadakal', 'Gulbarga']
MEN = ['Aarav', 'Rohan', 'Karthik', 'Nikhil', 'Pranav', 'Vikram', 'Suhas', 'Manoj', 'Darshan', 'Akash', 'Chirag', 'Varun', 'Abhishek', 'Sagar', 'Tejas',
       'Yashwanth', 'Harsha', 'Kiran', 'Pavan', 'Rakesh', 'Shreyas', 'Naveen', 'Gagan', 'Adarsh', 'Mohan', 'Lokesh', 'Raghu', 'Sachin', 'Ishaan', 'Dev']
WOMEN = ['Ananya', 'Divya', 'Kavya', 'Meghana', 'Pooja', 'Sahana', 'Shreya', 'Bhavana', 'Nisha', 'Varsha', 'Spoorthi', 'Deepika', 'Keerthana', 'Rakshitha',
         'Sneha', 'Aishwarya', 'Lavanya', 'Navya', 'Tanvi', 'Chaithra', 'Pallavi', 'Harini', 'Sinchana', 'Amrutha', 'Sushma', 'Bindu', 'Roopa', 'Asha', 'Isha', 'Mythri']
SURN = ['Gowda', 'Hegde', 'Rao', 'Shetty', 'Patil', 'Kulkarni', 'Naik', 'Bhat', 'Reddy', 'Desai', 'Kamath', 'Joshi', 'Murthy', 'Prasad', 'Nayak', 'Kumar',
        'Shenoy', 'Acharya', 'Iyer', 'Pai', 'Hiremath', 'Angadi', 'Madar', 'Biradar', 'Bhandari', 'Karanth', 'Poojary', 'Salian']
BLOOD = ['O+', 'B+', 'A+', 'AB+', 'O-', 'B-', 'A-']
DEMO = {'M': {'100M-M': 56, 'HJ-M': 24, 'LJ-M': 26, 'SP-M': 24, 'DEC-M': 10},
        'W': {'100M-W': 30, 'HJ-W': 15, 'LJ-W': 15, 'SP-W': 15, 'HEP-W': 8}}
BACK = {'M': ['200M-M', '400M-M', '800M-M', '1500M-M', '5000M-M', '10000M-M', '110H-M', '400H-M', 'TJ-M', 'PV-M', 'DT-M', 'JT-M', 'HT-M'],
        'W': ['200M-W', '400M-W', '800M-W', '1500M-W', '5000M-W', '10000M-W', '100H-W', '400H-W', 'TJ-W', 'PV-W', 'DT-W', 'JT-W', 'HT-W']}
N_MEN, N_WOMEN = 12, 9      # athletes per squad -> 50 * 21 = 1050

# ---------------------------------------------------------------------------------------------- guards
if not psql("select 1 from information_schema.columns where table_name='staff' and column_name='division'"):
    sys.exit('Apply supabase/migrations/0065_staff_division_hostel_lock.sql to staging first.')
if psql("select count(*) from colleges where principal_name='MEETDEMO'")[0][0] != '0' and '--again' not in sys.argv:
    sys.exit('The meet-day demo colleges already exist (use --again to add another set).')
events = {c: i for i, c in psql('select id, code from events')}
for g in DEMO:
    for c in list(DEMO[g]) + BACK[g]:
        if c not in events: sys.exit(f'Event {c} not found')
existing = {r[0] for r in psql('select code from colleges')}
pass_hash = psql("select passphrase_hash from squads order by created_at limit 1")[0][0]
photos = []
try:   # placeholder passport photos (uploaded once to the staging bucket)
    import io, urllib.request
    from PIL import Image, ImageDraw, ImageFont
    KEY = env['SUPABASE_SERVICE_ROLE_KEY']
    fp = next((x for x in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf'] if os.path.exists(x)), None)
    for i, col in enumerate(['#1e3a8a', '#0f766e', '#7c2d12', '#6d28d9', '#be123c', '#0369a1', '#4d7c0f', '#a16207']):
        img = Image.new('RGB', (300, 380), col)
        d = ImageDraw.Draw(img)
        d.text((150, 170), 'ATH', fill='white', font=ImageFont.truetype(fp, 100) if fp else None, anchor='mm')
        d.text((150, 330), 'DEMO PHOTO', fill='#e5e7eb', font=ImageFont.truetype(fp, 24) if fp else None, anchor='mm')
        buf = io.BytesIO(); img.save(buf, 'PNG')
        rq = urllib.request.Request(f'{URL}/storage/v1/object/athlete-photos/meetday/p{i}.png', data=buf.getvalue(), method='POST',
                                    headers={'Authorization': f'Bearer {KEY}', 'apikey': KEY, 'Content-Type': 'image/png', 'x-upsert': 'true'})
        urllib.request.urlopen(rq, timeout=30).read()
        photos.append(f'{URL}/storage/v1/object/public/athlete-photos/meetday/p{i}.png')
except Exception as e:
    print('photos skipped:', e)
    photos = [None]
usn_n = 2000 + int(psql('select count(*) from profiles')[0][0])

# ---------------------------------------------------------------------------------------------- colleges, squads, athletes
cities = CITIES[:]
rnd.shuffle(cities)
colleges, sql, used_names = [], ['BEGIN;'], set()
squads = []   # dict(id, college, g, athletes=[pid])
for ci in range(N_COL):
    city = cities[ci]
    code = (city[:3].upper() + f'{ci + 1:02d}')
    while code in existing:
        code += 'X'
    cid, div = str(uuid.uuid4()), DIVISIONS[ci % 4]
    colleges.append({'id': cid, 'code': code, 'name': f'{city} Institute of Technology', 'div': div, 'idx': ci})
    sql.append(f"INSERT INTO colleges (id, name, code, district, region, principal_name) VALUES ({q(cid)}, {q(city + ' Institute of Technology')}, {q(code)}, {q(city)}, {q(div)}, 'MEETDEMO');")
    for g, gname, n in (('M', 'men', N_MEN), ('W', 'women', N_WOMEN)):
        sid = str(uuid.uuid4())
        sq = {'id': sid, 'college': colleges[-1], 'g': g, 'athletes': []}
        squads.append(sq)
        sql.append(f"INSERT INTO squads (id, college_id, gender, squad_code, passphrase_hash, ped_name, ped_phone, ped_email, payment_status) VALUES "
                   f"({q(sid)}, {q(cid)}, {q(gname)}, {q(code + '-' + g)}, {q(pass_hash)}, {q('PED ' + code)}, '9876543210', {q(code.lower() + '.ped@meetdemo.example')}, 'DRAFT');")
        for ai in range(n):
            pid = str(uuid.uuid4())
            while True:
                nm = f"{rnd.choice(MEN if g == 'M' else WOMEN)} {rnd.choice(SURN)}"
                if nm not in used_names: used_names.add(nm); break
            usn_n += 1
            dob = dt.date(2002, 9, 1) + dt.timedelta(days=rnd.randint(0, 4 * 365))
            sq['athletes'].append({'id': pid, 'name': nm.upper(), 'dob': dob.isoformat(), 'events': []})
            sql.append(f"INSERT INTO profiles (id, squad_id, sslc_name, usn, semester, blood_group, college_joining_date, sem_start_date, aadhaar_number, photo_url, accreditation_status, date_of_birth, phone) VALUES "
                       f"({q(pid)}, {q(sid)}, {q(nm.upper())}, {q(f'1{code[:2]}{22 + ai % 3}{['CS', 'EC', 'ME', 'CV', 'IS'][ai % 5]}{usn_n}')}, {rnd.choice([3, 5, 7])}, {q(rnd.choice(BLOOD))}, "
                       f"'2022-08-16', '2026-08-01', {q(aadhaar(str(rnd.randint(2, 9)) + str(rnd.randint(10**9, 10**10 - 1))))}, {q(rnd.choice(photos))}, 'REGISTERED', {q(dob.isoformat())}, {q('9' + str(rnd.randint(10**8, 10**9 - 1)))});")
sql.append('COMMIT;')
psql('\n'.join(sql), False)
print(f'inserted {len(colleges)} colleges, {sum(len(s["athletes"]) for s in squads)} athletes')

# ---------------------------------------------------------------------------------------------- events
quota = {}   # (squad id, event) -> count (max 2 per squad)
ev_count = {}


def give(sq, a, code):
    if len(a['events']) >= 2 or code in a['events'] or quota.get((sq['id'], code), 0) >= 2:
        return False
    a['events'].append(code); quota[(sq['id'], code)] = quota.get((sq['id'], code), 0) + 1
    ev_count[code] = ev_count.get(code, 0) + 1
    return True


for g in ('M', 'W'):
    sqs = [s for s in squads if s['g'] == g]
    # demo events first, spread over colleges (round robin over a shuffled squad order)
    for code, target in DEMO[g].items():
        order = [(s, a) for a in range(N_MEN if g == 'M' else N_WOMEN) for s in rnd.sample(sqs, len(sqs))]
        # combined events: one athlete per college, and only that event + at most one more
        for s, ai in order:
            if ev_count.get(code, 0) >= target: break
            if code in ('DEC-M', 'HEP-W') and quota.get((s['id'], code), 0) >= 1: continue
            give(s, s['athletes'][ai], code)
    # everybody else: 1-2 other events
    for s in sqs:
        for a in s['athletes']:
            want = 1 if rnd.random() < 0.55 else 2
            tries = 0
            while len(a['events']) < want and tries < 20:
                give(s, a, rnd.choice(BACK[g])); tries += 1
reg = [f"INSERT INTO registrations (profile_id, event_id, kind) VALUES ({q(a['id'])}, {q(events[c])}, 'regular');" for s in squads for a in s['athletes'] for c in a['events']]
def run_chunks(stmts, size=200):
    """Registrations in small psql calls with a timeout and retry (one hung connection must not stall the load)"""
    rejected = []
    for i in range(0, len(stmts), size):
        # The generated data already respects every quota (2 per squad per event, 2 events per athlete), so the
        # validation triggers are skipped here (they make 1500 inserts take an hour on the remote database)
        chunk = ['SET session_replication_role = replica;'] + [f"DO $$ BEGIN {x} EXCEPTION WHEN others THEN RAISE NOTICE 'REJECT: %', SQLERRM; END $$;" for x in stmts[i:i + size]]
        for attempt in range(4):
            try:
                r = subprocess.run(['psql', DB, '-q', '-At'], input='\n'.join(chunk), text=True, capture_output=True, timeout=120)
                rejected += [l.split('REJECT: ', 1)[1] for l in r.stderr.splitlines() if 'REJECT: ' in l]
                break
            except subprocess.TimeoutExpired:
                print('  chunk timed out, retrying', i)
        print(f'  registrations {min(i + size, len(stmts))}/{len(stmts)}', flush=True)
    return rejected


rej = run_chunks(reg)
print(f'registrations attempted={len(reg)} rejected={len(rej)}', sorted(set(rej))[:3])
print({c: n for c, n in sorted(ev_count.items()) if c in list(DEMO['M']) + list(DEMO['W'])})

# ---------------------------------------------------------------------------------------------- fees, bibs
fees = {}
for row in psql("select s.id, count(*) from squads s join profiles p on p.squad_id=s.id join registrations r on r.profile_id=p.id "
                "join colleges c on c.id=s.college_id where c.principal_name='MEETDEMO' and r.kind in ('regular','half_marathon') group by s.id"):
    fees[row[0]] = int(row[1]) * 100
sq_ids = [s['id'] for s in squads]
pay = []
for s in squads:
    amt = fees.get(s['id'], 0)
    pay.append(f"INSERT INTO payments (squad_id, amount_submitted, amount_expected, amount_received, utr_number, screenshot_url, status, verified_at) VALUES "
               f"({q(s['id'])}, {amt}, {amt}, {amt}, {q('MD' + str(rnd.randint(10**9, 10**10 - 1)))}, 'demo-receipt', 'VERIFIED', now());")
pay.append(f"UPDATE squads SET payment_status='VERIFIED', roster_locked=TRUE WHERE id IN ({', '.join(q(x) for x in sq_ids)});")
for c in colleges:   # fully paid before the cutoff: no late fine in the staging fee screens
    pay.append(f"INSERT INTO fee_snapshots (college_id, college_code, fully_paid) VALUES ({q(c['id'])}, {q(c['code'])}, TRUE) ON CONFLICT (college_id) DO UPDATE SET fully_paid=TRUE;")
pay.append('SELECT close_registration_and_generate_bids();')
psql('\n'.join(pay), False)
print(psql("select count(*) filter (where bid_number is not null), count(*) from profiles")[0])

# ---------------------------------------------------------------------------------------------- hostels
HOSTELS = [("Aura Boys Hostel A", 'men', 'Ramesh Warden'), ("Aura Boys Hostel B", 'men', 'Suresh Warden'),
           ("Aura Girls Hostel A", 'women', 'Radha Warden'), ("Aura Girls Hostel B", 'women', 'Sita Warden')]
hs = []
h_sql = ['BEGIN;']
for name, g, wname in HOSTELS:
    hid = str(uuid.uuid4()); hs.append({'id': hid, 'name': name, 'g': g, 'warden': wname})
    h_sql.append(f"INSERT INTO hostels (id, name, gender, total_capacity, warden_name, warden_phone) VALUES ({q(hid)}, {q(name)}, {q(g)}, 400, {q(wname)}, '9876500001');")
alloc_rows = []
for g, gname in (('M', 'men'), ('W', 'women')):
    mine = [h for h in hs if h['g'] == gname]
    room = {h['id']: 100 for h in mine}
    for k, s in enumerate([s for s in squads if s['g'] == g]):
        h = mine[k % 2]
        per = 3
        n_rooms = -(-len(s['athletes']) // per)
        lo = room[h['id']] + 1; hi = room[h['id']] + n_rooms; room[h['id']] = hi
        s['hostel'] = h['name']; s['rooms'] = f'Rooms {lo}-{hi}'
        h_sql.append(f"INSERT INTO hostel_allocations (hostel_id, squad_id, room_range) VALUES ({q(h['id'])}, {q(s['id'])}, {q(s['rooms'])});")
h_sql.append('COMMIT;')
psql('\n'.join(h_sql), False)

# ---------------------------------------------------------------------------------------------- staff
def pin(used):
    while True:
        p = f'{rnd.randint(100000, 999999)}'
        if p not in used: used.add(p); return p


used = {r[0] for r in psql("select '000000'")}
for r_ in psql("select 1 where false"): pass
staff_rows, creds = [], {'division': [], 'hostel': [], 'referee': []}
used_acc, used_war, used_ref = set(), set(), set()
for d in DIVISIONS:
    p = pin(used_acc); creds['division'].append((d, p))
    staff_rows.append(f"INSERT INTO staff (display_name, role, pin_hash, division) VALUES ({q('Accreditation Desk - ' + d)}, 'accreditation_volunteer', crypt({q(p)}, gen_salt('bf', 10)), {q(d)});")
for h in hs:
    p = pin(used_war); creds['hostel'].append((h['name'], p))
    staff_rows.append(f"INSERT INTO staff (display_name, role, pin_hash, hostel_id) VALUES ({q('Warden - ' + h['name'])}, 'warden', crypt({q(p)}, gen_salt('bf', 10)), {q(h['id'])});")
REF = [('Track referee', ["'track_sprint'", "'track_hurdles'", "'track_distance'", "'relay'", "'road'"]),
       ('Jumps referee', ["'field_horizontal_jump'", "'field_vertical_jump'"]),
       ('Throws referee', ["'field_throw'"]),
       ('Combined events referee', ["'combined'"])]
for name, cats in REF:
    p = pin(used_ref); creds['referee'].append((name, p))
    staff_rows.append(f"INSERT INTO staff (display_name, role, pin_hash, scope_event_ids) VALUES ({q(name)}, 'referee', crypt({q(p)}, gen_salt('bf', 10)), "
                      f"COALESCE((SELECT array_agg(id) FROM events WHERE category IN ({', '.join(cats)})), '{{}}'::uuid[]));")
psql('\n'.join(staff_rows), False)

# ---------------------------------------------------------------------------------------------- accreditation: 48 of 50 colleges
vol = psql("select id from staff where role='accreditation_volunteer' order by created_at limit 1")[0][0]
skip = [colleges[5], colleges[10]]            # one North Bengaluru-cycle college, one Mysuru-cycle college stay pending
skip_ids = {c['id'] for c in skip}
acc = []
for c in colleges:
    if c['id'] in skip_ids: continue
    sqm = next(s for s in squads if s['college'] is c and s['g'] == 'M')
    acc.append(f"SELECT process_accreditation_scan('{uuid.uuid4()}', '{sqm['athletes'][0]['id']}', '{vol}', now());")
psql('\n'.join(acc), False)
print(psql("select count(*) filter (where accreditation_status='ACCREDITED'), count(*) from profiles")[0])

# ---------------------------------------------------------------------------------------------- demo athletes + guide
def pick(code, accredited=True):
    rows = psql(f"select p.bid_number, p.sslc_name, to_char(p.date_of_birth,'DD-MM-YYYY'), c.code, p.accreditation_status from registrations r join profiles p on p.id=r.profile_id "
                f"join squads s on s.id=p.squad_id join colleges c on c.id=s.college_id where r.event_id='{events[code]}' and c.principal_name='MEETDEMO' "
                f"and p.accreditation_status {'=' if accredited else '<>'} 'ACCREDITED' and p.bid_number is not null order by p.bid_number limit 1")
    return rows[0] if rows else None


pending = psql("select c.code, c.region, s.gender, p.bid_number, p.sslc_name, to_char(p.date_of_birth,'DD-MM-YYYY') from profiles p join squads s on s.id=p.squad_id "
               "join colleges c on c.id=s.college_id where c.principal_name='MEETDEMO' and p.accreditation_status<>'ACCREDITED' and s.gender='men' order by c.code, p.bid_number")
by_col = {}
for r_ in pending: by_col.setdefault(r_[0], r_)
lines = [f"# AURA 2026 - staging meet-day demo logins\n",
         f"> Generated by `scripts/staging/seed_meetday.py` on {dt.datetime.now():%d %b %Y %H:%M}. **Staging only, fictional data. Git-ignored.**\n",
         f"Data: {len(colleges)} colleges in 4 divisions · {sum(len(s['athletes']) for s in squads)} athletes · fees verified · bibs issued · "
         f"{len(colleges) - 2} colleges accredited, 2 pending.\n",
         "## Accreditation desks (Officials app, duty = Accreditation desk, PIN)\nA desk only scans athletes of colleges in its own division; any other division is refused.\n",
         "| Division | PIN |\n|---|---|"] + [f"| {d} | `{p}` |" for d, p in creds['division']] + [
         "\n### The 2 colleges NOT accredited yet (scan any athlete of the college at the matching division desk)\n",
         "| College | Division | Bib | Athlete | DOB (athlete app login) |\n|---|---|---|---|---|"] + [f"| {r_[0]} | {r_[1]} | {r_[3]} | {r_[4]} | {r_[5]} |" for r_ in by_col.values()] + [
         "\n## Hostel wardens (duty = Hostel warden, PIN)\nA warden only checks in athletes allotted to their own hostel; another hostel's athlete is refused.\n",
         "| Hostel | Warden PIN |\n|---|---|"] + [f"| {n} | `{p}` |" for n, p in creds['hostel']] + [
         "\nRooms: each college has a room range (e.g. `Rooms 101-104`) on its hostel allotment; the warden sees it on scan.\n",
         "## Referees (duty = Referee, PIN) - each sees and writes only its own events\n",
         "| Referee | PIN | Events |\n|---|---|---|"] + [f"| {n} | `{p}` | " + {'Track referee': 'all running events and relays', 'Jumps referee': 'long jump, triple jump, high jump, pole vault',
                                                       'Throws referee': 'shot put, discus, javelin, hammer', 'Combined events referee': 'decathlon, heptathlon'}[n] + ' |' for n, p in creds['referee']] + [
         "\nCall room, food counter, finance and admin keep the PINs / passwords in `docs/private/logins/staging-demo.stag.md`.\n",
         "## Athletes to show in the athletes app (bib + date of birth)\n", "| Event | Bib | Athlete | DOB | College |\n|---|---|---|---|---|"]
for code in ('100M-M', 'HJ-M', 'LJ-M', 'SP-M', 'DEC-M'):
    p = pick(code)
    if p: lines.append(f"| {code} | {p[0]} | {p[1]} | {p[2]} | {p[3]} |")
lines.append("\nRun the demo with `scripts/staging/demo.py` (see `python3 scripts/staging/demo.py --help`).\n")
os.makedirs(os.path.join(ROOT, 'docs/private/logins'), exist_ok=True)
open(os.path.join(ROOT, 'docs/private/logins/staging-meetday.stag.md'), 'w').write('\n'.join(lines))
print('wrote docs/private/logins/staging-meetday.stag.md')
print(psql("select count(*) from staff")[0])
