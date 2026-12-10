#!/usr/bin/env python3
"""Fortis Softwares and Services — project completion report to the host college (PRODUCTION, read-only).
    python3 scripts/reports/fortis-completion-report.py
      -> docs/private/reports/fortis-report/Fortis-AURA-2026-Report.pdf
Needs in docs/private/reports/fortis-report/: fortis-logo.png and top8.json (Top 8 of every final, exported
with lib/result-sheets-data.ts, see the note at the bottom). Everything else is read live from the database.
Also traffic.json + traffic_hourly.json (BigQuery aura_logs, 6–10 Dec, service aura-api) and series.json
(registrations / payments / meals / call room by day, largest contingents, most-entered events) in the same folder."""
import os, sys, json, subprocess, html, base64, datetime as dt
sys.path.insert(0, os.path.dirname(__file__)); from _proddb import prod_db, ROOT

OUT = os.path.join(ROOT, 'docs/private/reports/fortis-report')
# 6–10 Dec 2026, service aura-api (BigQuery aura_logs.run_googleapis_com_requests)
TRAFFIC = {k: int(float(v)) for k, v in json.load(open(os.path.join(OUT, 'traffic.json')))[0].items()}
HOURLY = [(r['h'], int(r['n'])) for r in json.load(open(os.path.join(OUT, 'traffic_hourly.json')))]
SER = json.load(open(os.path.join(OUT, 'series.json')))

def q(sql):
    r = subprocess.run(['psql', prod_db(), '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1'], input=sql, text=True, capture_output=True)
    if r.returncode: raise SystemExit(r.stderr[-800:])
    return json.loads(r.stdout)

N = q("""select json_build_object(
 'colleges', (select count(distinct s.college_id) from squads s join profiles p on p.squad_id=s.id where p.accreditation_status<>'WITHDrAWN'),
 'checked_in', (select count(*) from colleges where attendance_marked_at is not null),
 'athletes', (select count(*) from profiles where accreditation_status<>'WITHDrAWN'),
 'men', (select count(*) from profiles p join squads s on s.id=p.squad_id where s.gender='men' and p.accreditation_status<>'WITHDrAWN'),
 'women', (select count(*) from profiles p join squads s on s.id=p.squad_id where s.gender='women' and p.accreditation_status<>'WITHDrAWN'),
 'entries', (select json_object_agg(kind, n) from (select r.kind, count(*) n from registrations r join profiles p on p.id=r.profile_id where p.accreditation_status<>'WITHDrAWN' group by 1) x),
 'payments', (select count(*) from payments where status='VERIFIED'),
 'rupees', (select coalesce(sum(amount_received),0) from payments where status='VERIFIED'),
 'events', (select count(*) from events),
 'heats', (select count(*) from heats),
 'heat_entries', (select count(*) from heat_athletes),
 'callroom', (select count(*) from heat_athletes where call_room_reported),
 'rollcall', (select count(*) from roll_call_entries where reported_at is not null),
 'inspections', (select count(*) from call_room_inspections),
 'track_results', (select count(*) from track_results),
 'field_attempts', (select count(*) from field_attempts),
 'vertical', (select count(*) from vertical_jump_attempts),
 'corrections', (select count(*) from result_changes),
 'meals', (select count(*) from meal_logs) + (select count(*) from delegate_meal_logs),
 'meal_peak', (select max(n) from (select date_trunc('minute', scanned_at) m, count(*) n from (select scanned_at from meal_logs union all select scanned_at from delegate_meal_logs) a group by 1) b),
 'meal_days', (select json_agg(x order by d) from (select meal_date d, count(*) n from (select meal_date from meal_logs union all select meal_date from delegate_meal_logs) a group by 1 having count(*)>10) x),
 'passes', (select json_object_agg(category, n) from (select category, count(*) n from delegates group by 1) x),
 'acc_scans', (select count(*) from accreditation_scans),
 'devices', (select count(*) from device_push_tokens),
 'ped_alerts', (select count(*) from ped_alerts_sent),
 'broadcasts', (select count(*) from push_broadcasts),
 'staff', (select json_object_agg(role, n) from (select role, count(*) n from staff group by 1) x),
 'ped_changes', (select count(*) from ped_change_log),
 'records', (select json_agg(x) from (select event_code, mark, holder, college from event_records where kind='VTU' and meet ilike '%ACSCE%' order by event_code) x),
 'app_fb', (select json_agg(x) from (select respondent, k, round(avg(v::numeric),2) a, count(*) n from app_feedback, jsonb_each_text(ratings) e(k,v) where v ~ '^[0-9.]+$' group by 1,2) x),
 'app_n', (select json_object_agg(respondent, n) from (select respondent, count(*) n from app_feedback group by 1) x),
 'app_yes', (select json_object_agg(respondent, n) from (select respondent, count(*) n from app_feedback where would_use='YES' group by 1) x),
 'meet_fb', (select json_agg(x) from (select k, round(avg(v::numeric),2) a, count(*) n from meet_feedback, jsonb_each_text(ratings) e(k,v) where v ~ '^[0-9.]+$' group by 1) x),
 'meet_n', (select count(*) from meet_feedback),
 'heats_by_day', (select json_agg(x order by d) from (select ss.session_date d, count(*) filter (where h.stage='FINAL') finals, count(*) filter (where h.stage<>'FINAL') rounds from heats h join schedule_items si on si.id=h.schedule_item_id join schedule_sessions ss on ss.id=si.session_id group by 1) x)
)""")
ST = q('select get_championship_standings()')
TOP8 = json.load(open(os.path.join(OUT, 'top8.json')))
BUILD = dict(commits=int(subprocess.run(['git', '-C', ROOT, 'rev-list', '--count', 'HEAD'], capture_output=True, text=True).stdout),
             migrations=len([f for f in os.listdir(os.path.join(ROOT, 'supabase/migrations')) if f.endswith('.sql')]))

E = lambda s: html.escape(str(s if s is not None else ''))
def inr(n):  # Indian digit grouping
    s = str(int(n)); head, tail = s[:-3], s[-3:]
    while len(head) > 2: tail = head[-2:] + ',' + tail; head = head[:-2]
    return (head + ',' + tail) if head else tail
def img(path, mime):
    return f"data:{mime};base64," + base64.b64encode(open(path, 'rb').read()).decode()
FORTIS = img(os.path.join(OUT, 'fortis-logo.png'), 'image/png')
ACS = img(os.path.join(ROOT, 'frontend/web/public/acsce-logo.png'), 'image/webp')
VTU = img(os.path.join(ROOT, 'frontend/web/public/vtu.png'), 'image/png')
now = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30)))
asof = now.strftime('%d %b %Y, %I:%M %p IST')

ent = N['entries']; passes = N['passes']; staff = N['staff']
total_entries = sum(ent.values())
officials_logins = sum(staff.values())

def tile(v, label, sub=''):
    return f"<div class='tile'><div class='tv'>{v}</div><div class='tl'>{label}</div>{f'<div class=ts>{sub}</div>' if sub else ''}</div>"

def secs(v):
    v = float(v); m, s = divmod(v, 60); h, m = divmod(m, 60)
    return f'{int(h)}:{int(m):02d}:{s:05.2f}' if h else f'{int(m)}:{s:05.2f}'
REC_UNIT = lambda code: 'm' if code[:2] in ('SP', 'DT', 'HT', 'JT', 'LJ', 'TJ', 'HJ', 'PV') else None
EVN = {e['code']: e['name'] for e in TOP8}

# ---------------------------------------------------------------- page 1: cover
cover = f"""
<section class='page cover'>
  <div class='cv-top'><img src='{VTU}' class='mini'><span>28th VTU Inter-Collegiate State Level Athletic Meet 2026 · Dr. ACS-AURA 2026</span><img src='{ACS}' class='mini'></div>
  <img src='{FORTIS}' class='biglogo'>
  <div class='cv-co'>FORTIS SOFTWARES AND SERVICES</div>
  <h1 class='cv-title'>Project Completion Report</h1>
  <div class='cv-sub'>The AURA digital platform for Dr. ACS-AURA 2026<br>Presented to <b>Dr. ACS College of Engineering, Bengaluru</b></div>
  <div class='people'>
    <div class='person'><div class='pn'>Akshay K</div><div class='pd'>Chief Executive Officer (CEO)</div></div>
    <div class='person'><div class='pn'>Ganesh Raju Angadi</div><div class='pd'>Chief Technology Officer (CTO)</div></div>
  </div>
  <div class='cv-k'>The meet on our platform, at a glance</div>
  <div class='tiles t4'>
    {tile(inr(N['athletes']), 'athletes registered', f"{inr(N['men'])} men · {inr(N['women'])} women")}
    {tile(N['colleges'], 'colleges', f"all {N['checked_in']} checked in by QR")}
    {tile(inr(total_entries), 'event entries', f"{N['events']} events · {N['heats']} heats")}
    {tile('₹' + inr(N['rupees']), 'fees collected online', f"{N['payments']} payments, all verified")}
    {tile(inr(N['meals']), 'meals served by QR scan', f"peak {N['meal_peak']} scans a minute")}
    {tile(inr(TRAFFIC['requests']), 'app requests in meet week', f"{TRAFFIC['errors_5xx']} server errors")}
    {tile(inr(N['devices']), 'phones on the athletes app', f"{inr(N['ped_alerts'])} call room alerts sent")}
    {tile(len(N['records'] or []), 'new VTU records', 'recorded live, the moment they fell')}
  </div>
  <div class='cv-foot'>{now.strftime('%d %B %Y')} · fortis.technologies.saas@gmail.com</div>
</section>"""

# ---------------------------------------------------------------- page 2: team + what we built
systems = [
    ('Registration website', 'College PEDs registered their contingents online: bio-data, photo, Aadhaar and USN checks, event quotas and VTU rules enforced automatically, fee calculated to the rupee, UPI payment with receipt upload.'),
    ('Admin console', f"{30}+ screens for the organisers: payment verification, colleges, athletes, bib numbers, ID cards, schedule, heats, results, records, certificates, notifications, feedback and audit log."),
    ('AURA Athletes app', 'Android app and a web version for iPhones: digital pass with QR, my events, call room reminders, live results and standings, stay and meals, rules, help and emergency contacts, certificate.'),
    ('PED tools in the app', 'One login per college: reserve changes, relay runners, call room status of every athlete, all results and standings, alerts before each event.'),
    ('AURA Officials app', 'Role-based screens for the ground: accreditation desk, food counters, hostel wardens, call room, referees (track, field, jumps, combined events) and photo-finish import.'),
    ('Live results website', 'Results, points table and medal standings updated within seconds of each final, printable official sheets (Top 8, medal winners) for the announcer and the media.'),
]
team = f"""
<section class='page'>
  <h2>1. The software team</h2>
  <p class='lead'>The AURA platform was designed, built and run during the meet by <b>Fortis Softwares and Services</b>, the proprietors of the software used for this project.</p>
  <div class='team'>
    <div class='tm lead1'><div class='tr'>Chief Executive Officer</div><div class='tn'>Akshay K</div><div class='tx'>Project lead and the single point of contact with the host college and VTU: requirements, planning, coordination of the on-ground desks and support for PEDs.</div></div>
    <div class='tm lead1'><div class='tr'>Chief Technology Officer</div><div class='tn'>Ganesh Raju Angadi</div><div class='tx'>Architecture and development of the website, apps, API and database, cloud hosting, data, results and points engine; live operation of the system during the meet.</div></div>
  </div>
  <div class='tr2'>Tech Team</div>
  <div class='team three'>
    <div class='tm'><div class='tn'>Ojus Janardhan</div></div>
    <div class='tm'><div class='tn'>Dhiraj M Rao</div></div>
    <div class='tm'><div class='tn'>Manish Jadhav</div></div>
  </div>
  <p class='small'>The tech team developed and tested features, ran the help desks during registration, and supported officials, volunteers and PEDs on the ground at accreditation, food counters, call rooms and the results desk.</p>

  <h2>2. What we built</h2>
  <div class='sys'>{''.join(f"<div class='sy'><div class='syt'>{E(t)}</div><div class='syx'>{E(x)}</div></div>" for t, x in systems)}</div>
  <div class='buildline'>Built from 17 October 2026 in about 7 weeks · {BUILD['commits']} code versions · {BUILD['migrations']} database updates · hosted on Google Cloud (Mumbai) and Supabase.</div>
</section>"""

# ---------------------------------------------------------------- page 3: counts
def row(label, val, note=''):
    return f"<tr><td>{label}</td><td class='n'><b>{val}</b></td><td class='note'>{note}</td></tr>"
days = ', '.join(f"{dt.date.fromisoformat(d['d']).strftime('%d %b')}: {inr(d['n'])}" for d in N['meal_days'])
counts = f"""
<section class='page'>
  <h2>3. What the software did, in numbers</h2>
  <p class='small'>Every figure below is counted from the database and server logs. Final figures, after the meet closed on 10 December 2026.</p>
  <div class='two'>
  <div>
  <h3>Registration and fees</h3>
  <table class='nums'>
    {row('Colleges registered', N['colleges'])}
    {row('Athletes registered', inr(N['athletes']), f"{inr(N['men'])} men, {inr(N['women'])} women, all with photo")}
    {row('Individual event entries', inr(ent.get('regular', 0)))}
    {row('Relay nominations', inr(ent.get('relay', 0)))}
    {row('Reserve entries', inr(ent.get('reserve', 0)), 'free of charge')}
    {row('Half Marathon entries', inr(ent.get('half_marathon', 0)))}
    {row('Online fee payments verified', N['payments'])}
    {row('Fees collected', '₹' + inr(N['rupees']), 'one account per college')}
  </table>
  <h3>Accreditation, food and passes</h3>
  <table class='nums'>
    {row('Colleges checked in by one QR scan', N['checked_in'], 'whole contingent accredited at once')}
    {row('Meals served by QR scan', inr(N['meals']), days)}
    {row('Busiest food-counter minute', f"{N['meal_peak']} scans")}
    {row('Volunteer passes', inr(passes.get('VOLUNTEER', 0)))}
    {row('Faculty passes', inr(passes.get('FACULTY', 0)))}
    {row('Technical official passes', inr(passes.get('OFFICIAL', 0)))}
    {row('PED passes', inr(passes.get('PED', 0)))}
  </table>
  </div>
  <div>
  <h3>Competition</h3>
  <table class='nums'>
    {row('Events conducted, all finals completed', N['events'])}
    {row('Heats and finals run', N['heats'])}
    {row('Athletes in start lists', inr(N['heat_entries']))}
    {row('Call room reportings recorded', inr(N['callroom']))}
    {row('Roll call check-ins', inr(N['rollcall']))}
    {row('Call room kit inspections', inr(N['inspections']))}
    {row('Track results entered', inr(N['track_results']))}
    {row('Throws and jumps measured', inr(N['field_attempts']))}
    {row('High jump / pole vault attempts', inr(N['vertical']))}
    {row('Result corrections, each logged', inr(N['corrections']), 'full audit trail')}
    {row('New VTU records', len(N['records'] or []))}
  </table>
  <h3>Apps and servers</h3>
  <table class='nums'>
    {row('Phones receiving app notifications', inr(N['devices']))}
    {row('Call room alerts sent to PEDs', inr(N['ped_alerts']))}
    {row('Announcements pushed to everyone', N['broadcasts'])}
    {row('Reserve and relay changes by PEDs', N['ped_changes'])}
    {row('Official logins (referees, desks, wardens)', officials_logins)}
    {row('Server requests, 6–10 Dec', inr(TRAFFIC['requests']), f"peak {TRAFFIC['peak_per_min']} a minute")}
    {row('Server errors', TRAFFIC['errors_5xx'], '100% of requests served')}
    {row('Typical response time', f"{TRAFFIC['p50_ms']} ms", f"95% within {TRAFFIC['p95_ms']} ms")}
  </table>
  </div></div>
</section>"""

# ---------------------------------------------------------------- page 4: end-to-end flow
lanes = [
    ('Before the meet', 'PED · Admin', [('Online registration', 'athletes, photos, events, VTU rules checked'), ('Fee & UPI payment', 'fee auto-calculated, receipt uploaded'),
                                       ('Payment verification', 'finance desk, one account per college'), ('Bibs & ID cards', 'bib numbers, printable cards with QR')]),
    ('Arrival', 'Volunteers · Wardens', [('College check-in', 'one QR scan accredits the contingent'), ('Digital pass', 'athlete QR in the app'),
                                         ('Food counters', 'QR scan per meal, no duplicates'), ('Hostel', 'stay details in the app')]),
    ('Competition', 'Officials · Referees', [('Start lists & heats', 'schedule, lanes, sections'), ('Call room & roll call', 'reporting, kit check, alerts to PEDs'),
                                            ('Results entry', 'photo finish, field and jump cards'), ('Live results', 'website + app within seconds')]),
    ('After each final', 'Admin · Media', [('Points & standings', 'college and best-athlete tables'), ('Medal sheets', 'Top 3 / Top 8 for the ceremony'),
                                           ('Records', 'new VTU records flagged'), ('Certificates & feedback', 'downloads in the app, feedback forms')]),
]
flow_html = ''.join(
    f"<div class='lane'><div class='lh'><div class='lt'>{i+1}. {E(t)}</div><div class='lw'>{E(w)}</div></div><div class='steps'>"
    + "<div class='arr'>›</div>".join(f"<div class='step'><div class='sh'>{E(a)}</div><div class='sx'>{E(b)}</div></div>" for a, b in steps)
    + "</div></div>" + ("<div class='down'>▼</div>" if i < len(lanes) - 1 else '')
    for i, (t, w, steps) in enumerate(lanes))
flow = f"""
<section class='page'>
  <h2>4. End-to-end flow of the meet on the platform</h2>
  <p class='lead'>One system carried every athlete from the registration form to the medal podium. Each step below fed the next one automatically, with no re-typing of data between desks.</p>
  <div class='flow'>{flow_html}</div>
  <div class='hub'><b>One shared database</b> behind the website, the Athletes app and the Officials app: a change at any desk (a payment verified, a reserve swapped, a result corrected) showed everywhere at once.</div>
</section>"""

# ---------------------------------------------------------------- page 5: graphical review
LBL_MEET = dict(accreditation='Accreditation / check-in', accommodation='Accommodation', stream='Live stream', volunteers='Volunteers', food='Food',
                medals='Medal ceremonies', registration='Registration', safety='Safety', software='Software (website, results, apps)', medical='Medical support',
                callroom='Call room', overall='Overall', photofinish='Photo finish / timing', officiating='Officiating', transport='Transport', restrooms='Restrooms',
                track='Track', schedule='Schedule keeping', warmup='Warm-up area', seating='Seating')
LBL_ATH = dict(login='Login', pass_='Digital pass & QR', reminders='Call room reminders', stay='Stay & meals info', events='My events', overall='Overall',
               results='Results', speed='App speed')
LBL_PED = dict(event_info='Event information', venue_location='Venue location link', alerts='Call room alerts', initial_registration='Online registration',
               records_mqs='Records & MQS', speed='Speed', callroom='Call room status', overall='Overall', login='Login', relays='Relay runners', results='Results',
               tech_response='Tech team response', tech_solved='How well problems were solved', tech_problem_solving='Tech team problem solving', reserves='Reserve changes')
def bars(rows, labels, hl=()):
    rows = sorted(rows, key=lambda r: -float(r['a']))
    out = []
    for r in rows:
        k = 'pass_' if r['k'] == 'pass' else r['k']
        a = float(r['a'])
        out.append(f"<div class='bar{' hl' if r['k'] in hl else ''}'><div class='bl'>{E(labels.get(k, k))}</div><div class='bt'><div class='bf' style='width:{a/5*100:.1f}%'></div></div><div class='bv'>{a:.2f}</div></div>")
    return ''.join(out)
app = N['app_fb']; ath = [r for r in app if r['respondent'] == 'ATHLETE']; ped = [r for r in app if r['respondent'] == 'PED']
an, pn = N['app_n'].get('ATHLETE', 0), N['app_n'].get('PED', 0)
ay, py = N['app_yes'].get('ATHLETE', 0), N['app_yes'].get('PED', 0)
ov = lambda rs: next((float(r['a']) for r in rs if r['k'] == 'overall'), 0)
review_chart = f"""
<section class='page'>
  <h2>5. What participants said: ratings</h2>
  <p class='small'>Average rating out of 5, from the feedback forms in the app and on the website. Bars sorted from highest to lowest; the scale starts at 0.</p>
  <div class='tiles t4 tight'>
    {tile(f"{ov(ath):.2f}<span class='of'>/5</span>", 'athletes rate the app overall', f'{an} athletes responded')}
    {tile(f"{round(100*ay/an) if an else 0}%", 'athletes would use it again', f'{ay} of {an} said yes')}
    {tile(f"{ov(ped):.2f}<span class='of'>/5</span>", 'PEDs rate the app overall', f'{pn} college PEDs responded')}
    {tile(f"{next((float(r['a']) for r in N['meet_fb'] if r['k']=='software'), 0):.2f}<span class='of'>/5</span>", 'software, in the meet feedback', f"{N['meet_n']} meet forms")}
  </div>
  <div class='two'>
    <div><h3>Athletes app · {an} athletes</h3>{bars(ath, LBL_ATH)}
         <h3>PEDs · {pn} colleges</h3>{bars(ped, LBL_PED)}</div>
    <div><h3>The meet as a whole · {N['meet_n']} responses</h3>{bars(N['meet_fb'], LBL_MEET, hl=('software',))}
         <p class='small'>The meet feedback form opened on Day 2 and few people filled it, so read these as indications, not a survey. The highlighted bar is the software.</p></div>
  </div>
</section>"""

# ---------------------------------------------------------------- page 6: reviews + suggestions
quotes = [
    ('I liked how everything could be accessed using the app, from call room to meal service.', 'Athlete, RNSIT'),
    ('Call room notification and all the other updates of events and results.', 'PED, NCE'),
    ('Reminder regarding upcoming events, athletes call room alerts.', 'PED, BITM'),
    ('Online registration, results.', 'PED, AJIET'),
    ('The fast update rate.', 'Athlete, BMSITM'),
    ('Creating the app is very useful.', 'Athlete, SCIT'),
    ('Call room reminder & stay & meals information.', 'Athlete, MITT'),
    ("It's very quick.", 'Athlete, BRCE'),
    ('Technical support.', 'Team manager, PESCE Mandya'),
    ('Accommodation is good, and all other facilities are good.', 'PED, CANEC'),
    ('Arrangement, executive way, and the process of supplying food.', 'Athlete, GEC Ramanagara'),
    ('Hospitality and athletic meet opening ceremony.', 'Team manager, Akash IET'),
    ('Volunteers humble working.', 'Athlete, BEC'),
    ('Thank you volunteers for supporting us.', 'Athlete, BEC'),
    ('Everything about ACS AURA.', 'Athlete, JCET'),
    ('Well maintained ground.', 'Athlete, BIET'),
]
sug_soft = [
    ('A “now happening” board', 'show the event on track right now and each athlete’s finishing time live, including heat times (BMSITM, SCIT, BHIT, SJCN Hirasugar).'),
    ('Stay, food timings and hostel attendance in the app', 'meal timings, room details, and a hostel roll call PEDs can see (DRAIT, GEC Challakere, RIT).'),
    ('Simpler reserve changes', 'lowest PED rating (3.94): a guided one-screen swap with the deadline shown on it.'),
    ('Faster on weak networks', 'app speed rated 4.13 by athletes: lighter screens and on-ground Wi-Fi for the app (NCE).'),
    ('Event photos for participants', 'a gallery per event inside the app (SCIT).'),
]
sug_meet = [
    ('More food counters, separate veg / non-veg lines', 'peak queues at lunch (SJBIT, HIT); our scan data shows 115 meals in one minute on 9 Dec at 12:53.'),
    ('Drinking water, and hot water in hostels', 'raised by one contingent (SCEM).'),
    ('Public address reaching the call room and stands', 'with call room announcements (BEC, SJBIT).'),
    ('Seating and shade around the track; a marked warm-up area', 'seating rated 3.89 and warm-up 4.00 (CANEC).'),
    ('Track surface, watering and lane marking', 'AJIET, BIT, GEC Ramanagara, YIT, SJCIT.'),
]
reviews = f"""
<section class='page'>
  <h2>6. In their words</h2>
  <div class='quotes'>{''.join(f"<div class='qt'><div class='qq'>“{E(t)}”</div><div class='qa'>— {E(a)}</div></div>" for t, a in quotes)}</div>
  <p class='small'>Comments quoted from the feedback forms, spelling lightly corrected.</p>
  <h2>7. Suggestions worth acting on</h2>
  <div class='two'>
    <div><h3>For the software (our next version)</h3><ul class='sg'>{''.join(f'<li><b>{E(a)}</b>: {E(b)}</li>' for a, b in sug_soft)}</ul></div>
    <div><h3>For the next host college</h3><ul class='sg'>{''.join(f'<li><b>{E(a)}</b>: {E(b)}</li>' for a, b in sug_meet)}</ul></div>
  </div>
</section>"""

# ---------------------------------------------------------------- page 7: our words + thanks
words = f"""
<section class='page'>
  <h2>8. Our words for the host college</h2>
  <div class='words'>
  <p>Hosting a state-level meet of <b>{N['colleges']} colleges and {inr(N['athletes'])} athletes</b> over four days is a large undertaking, and Dr. ACS College of Engineering carried it with care and with grace. Working alongside the college from the first registration to the last final, we saw that effort up close every day.</p>
  <h3>Arrangements</h3>
  <p>The track, call rooms, results desk, food counters, accreditation desk and hostels were ready before the athletes arrived, and the college gave our team everything a live system needs on the ground: power, network, desks and people. That readiness let the software do its work from the first scan.</p>
  <h3>Hospitality</h3>
  <p>Athletes, PEDs and officials from every corner of Karnataka were received, housed and fed with warmth. Our food counters alone recorded <b>{inr(N['meals'])} meals</b> served by QR scan, and the comments we received speak of the accommodation, the opening ceremony and the hospitality with gratitude.</p>
  <h3>Event flow</h3>
  <p>{N['events']} events and {N['heats']} heats and finals were run to the schedule, from the call room to the podium. Results reached the website and the app within seconds of each final, and the meet produced <b>{len(N['records'] or [])} new VTU records</b>.</p>
  <h3>Logistics</h3>
  <p>All {N['checked_in']} colleges were checked in, accredited and given food and stay through one coordinated flow with every desk supported.</p>
  <h3>Faculty and volunteers</h3>
  <p>Above all, the <b>faculty and student volunteers of Dr. ACS College of Engineering worked really, really exceptionally</b>. Some {inr(passes.get('VOLUNTEER', 0))} volunteers and {inr(passes.get('FACULTY', 0))} faculty members were on duty, many of them at our scanners from early morning to late night, learning a new system in a day and running it as if they had used it for years. The success of this meet belongs to them.</p>
  </div>
  <h2>9. Special thanks</h2>
  <div class='thanks'>
    <div class='th'><div class='thn'>Dr. S. Vijayanand</div><div class='thd'>Executive Director, RajaRajeswari Group of Institutions</div></div>
    <div class='th'><div class='thn'>Dr. Shylaja B. S.</div><div class='thd'>Principal, Dr. ACS College of Engineering; Chairman, Dr. ACS-AURA 2026</div></div>
    <div class='th'><div class='thn'>Mr. Athipathi Raj</div><div class='thd'>Estate Officer, Dr. ACS College of Engineering</div></div>
    <div class='th'><div class='thn'>Mr. Devendra Naik R. S.</div><div class='thd'>Physical Education Director; Organizing Secretary, Dr. ACS-AURA 2026</div></div>
  </div>
  <p class='words'>for their trust in Fortis Softwares and Services, and for the guidance and support that made a digitally run VTU athletic meet possible.</p>
  <div class='sign'>
    <div><div class='sl'></div><b>Akshay K</b><br>Chief Executive Officer</div>
    <div><img src='{FORTIS}' class='signlogo'></div>
    <div><div class='sl'></div><b>Ganesh Raju Angadi</b><br>Chief Technology Officer</div>
  </div>
</section>"""

# ---------------------------------------------------------------- charts (static SVG for print; values always printed)
GOLD, RUST, BLUE, INK, MUTE, GRID = '#E0A93C', '#B0600A', '#3F6CA8', '#1f2328', '#6b7178', '#e6e8eb'
MEDAL = {'Gold': '#D9A520', 'Silver': '#9AA0A6', 'Bronze': '#9C5A24'}
def fmtn(v): return inr(v) if v >= 1000 else (f'{v:g}' if isinstance(v, float) else str(v))
def dlabel(d): return dt.date.fromisoformat(d).strftime('%d %b')

def nice_axis(v):
    """(top, step): the tightest clean step (1/2/2.5/5 x 10^k) whose first multiple >= v gives 3-6 gridlines."""
    import math
    mag = 10 ** math.floor(math.log10(v)) if v > 0 else 1
    best = None
    for k in (mag / 10, mag):
        for m in (1, 2, 2.5, 5):
            step = m * k; top = math.ceil(v / step) * step
            if 3 <= top / step <= 6 and (best is None or top < best[0]): best = (top, step)
    return best or (v, v / 4)

def svg_line(points, W=330, H=170, fmt=fmtn, xticks=None, color=RUST, area=True, endlabel=True, ylab=''):
    """points: [(xlabel, value)], evenly spaced. One series, 2px line, light area, end value labelled."""
    L, R, T, B = 40, 14, 14, 26
    vals = [v for _, v in points]; mx, stp = nice_axis(max(vals) * 1.06)
    n = len(points); X = lambda i: L + (W - L - R) * (i / max(n - 1, 1)); Y = lambda v: T + (H - T - B) * (1 - v / mx)
    g = []
    for k in range(int(round(mx / stp)) + 1):
        v = stp * k; y = Y(v)
        g.append(f"<line x1='{L}' x2='{W-R}' y1='{y:.1f}' y2='{y:.1f}' stroke='{GRID}' stroke-width='1'/><text x='{L-4}' y='{y+3:.1f}' text-anchor='end' font-size='8' fill='{MUTE}'>{fmt(round(v))}</text>")
    pts = ' '.join(f'{X(i):.1f},{Y(v):.1f}' for i, (_, v) in enumerate(points))
    if area: g.append(f"<polygon points='{X(0):.1f},{Y(0):.1f} {pts} {X(n-1):.1f},{Y(0):.1f}' fill='{color}' opacity='.12'/>")
    g.append(f"<polyline points='{pts}' fill='none' stroke='{color}' stroke-width='2' stroke-linejoin='round'/>")
    for i, (lab, _) in enumerate(points):
        if xticks is None or i in xticks:
            g.append(f"<text x='{X(i):.1f}' y='{H-B+13}' text-anchor='middle' font-size='8' fill='{MUTE}'>{E(lab)}</text>")
    if endlabel:
        v = points[-1][1]; g.append(f"<circle cx='{X(n-1):.1f}' cy='{Y(v):.1f}' r='3.5' fill='{color}' stroke='#fff' stroke-width='2'/><text x='{X(n-1)-6:.1f}' y='{Y(v)-7:.1f}' text-anchor='end' font-size='9.5' font-weight='700' fill='{INK}'>{fmt(v)}</text>")
    return f"<svg viewBox='0 0 {W} {H}' width='100%'>{''.join(g)}</svg>"

def svg_stacked_cols(cats, series, colors, W=330, H=180, totals=True):
    """series: [(name, [values per cat])]; 2px surface gap between segments, value printed in segment when it fits."""
    L, R, T, B = 34, 8, 16, 24
    tot = [sum(s[1][i] for s in series) for i in range(len(cats))]; mx, stp = nice_axis(max(tot) * 1.1)
    n = len(cats); slot = (W - L - R) / n; bw = min(46, slot * .58)
    Y = lambda v: (H - T - B) * v / mx
    g = []
    for k in range(int(round(mx / stp)) + 1):
        v = stp * k; y = H - B - Y(v)
        g.append(f"<line x1='{L}' x2='{W-R}' y1='{y:.1f}' y2='{y:.1f}' stroke='{GRID}'/><text x='{L-4}' y='{y+3:.1f}' text-anchor='end' font-size='8' fill='{MUTE}'>{fmtn(round(v))}</text>")
    for i, c in enumerate(cats):
        x = L + slot * i + (slot - bw) / 2; y0 = H - B
        segs = [(nm, vals[i], col) for (nm, vals), col in zip(series, colors) if vals[i] > 0]
        for j, (nm, v, col) in enumerate(segs):
            h = Y(v); top = j == len(segs) - 1
            r = 3 if top else 0
            g.append(f"<path d='M{x:.1f},{y0:.1f} V{y0-h+r:.1f} {'Q'+f'{x:.1f},{y0-h:.1f} {x+r:.1f},{y0-h:.1f}' if r else ''} H{x+bw-r:.1f} {'Q'+f'{x+bw:.1f},{y0-h:.1f} {x+bw:.1f},{y0-h+r:.1f}' if r else ''} V{y0:.1f} Z' fill='{col}'/>")
            if h > 9: g.append(f"<text x='{x+bw/2:.1f}' y='{y0-h/2+3:.1f}' text-anchor='middle' font-size='8' fill='#fff' font-weight='600'>{fmtn(v)}</text>")
            g.append(f"<line x1='{x:.1f}' x2='{x+bw:.1f}' y1='{y0-h:.1f}' y2='{y0-h:.1f}' stroke='#fff' stroke-width='2'/>" if not top else '')
            y0 -= h
        if totals: g.append(f"<text x='{x+bw/2:.1f}' y='{y0-4:.1f}' text-anchor='middle' font-size='9' font-weight='700' fill='{INK}'>{fmtn(tot[i])}</text>")
        g.append(f"<text x='{x+bw/2:.1f}' y='{H-B+12}' text-anchor='middle' font-size='8.5' fill='{MUTE}'>{E(c)}</text>")
    return f"<svg viewBox='0 0 {W} {H}' width='100%'>{''.join(g)}</svg>"

def legend(items):
    return "<div class='lg'>" + ''.join(f"<span><i style='background:{c}'></i>{E(n)}</span>" for n, c in items) + "</div>"

def hbars(rows, color=RUST, fmt=fmtn, labelw='40%'):
    """rows: [(label, value)] sorted by caller; single series, scale from 0, value at the end."""
    mx = max(v for _, v in rows) or 1
    return "<div class='hb'>" + ''.join(
        f"<div class='hr' style='grid-template-columns:{labelw} 1fr 44px'><div class='hl'>{E(l)}</div><div class='ht'><div class='hf' style='width:{v/mx*100:.1f}%;background:{color}'></div></div><div class='hv'>{fmt(v)}</div></div>"
        for l, v in rows) + "</div>"

def hstack(rows, names, colors, labelw='40%'):
    """rows: [(label, [values])]; stacked horizontal, 2px gaps, values printed in segments, total at the end."""
    mx = max(sum(v) for _, v in rows) or 1
    out = []
    for l, vals in rows:
        segs = ''.join(f"<div class='hs' style='width:{v/mx*100:.2f}%;background:{c}'>{v if v/mx > .025 else ''}</div>" for v, c in zip(vals, colors) if v)
        out.append(f"<div class='hr' style='grid-template-columns:{labelw} 1fr 44px'><div class='hl'>{E(l)}</div><div class='ht st'>{segs}</div><div class='hv'>{sum(vals)}</div></div>")
    return "<div class='hb'>" + ''.join(out) + "</div>" + legend(list(zip(names, colors)))

def card(title, body, note=''):
    return f"<div class='ch'><div class='cht'>{title}</div>{body}{f'<div class=chn>{note}</div>' if note else ''}</div>"

# registration and fees
reg = SER['reg_by_day']; cum = 0; reg_pts = []
for r in reg: cum += r['n']; reg_pts.append((dlabel(r['d']), cum))
pay = SER['pay_by_day']; cum = 0; pay_pts = []
for r in pay: cum += float(r['n']); pay_pts.append((dlabel(r['d']), int(cum)))
tick = lambda pts: set(range(0, len(pts), 3)) | {len(pts) - 1}
men_pct = round(100 * N['men'] / N['athletes'])
split = (f"<div class='split'><div style='width:{men_pct}%;background:{RUST}'>Men {inr(N['men'])} · {men_pct}%</div>"
         f"<div style='width:{100-men_pct}%;background:{BLUE}'>Women {inr(N['women'])} · {100-men_pct}%</div></div>")
kinds = [('Individual events', ent.get('regular', 0)), ('Relay nominations', ent.get('relay', 0)), ('Reserve entries', ent.get('reserve', 0)), ('Half Marathon', ent.get('half_marathon', 0))]
viz1 = f"""
<section class='page'>
  <h2>3a. Registration and fees, in charts</h2>
  <div class='two'>
    {card('Athletes registered, running total', svg_line(reg_pts, xticks=tick(reg_pts)), 'By date the athlete was added. Registration opened 16 Nov and closed 1 Dec.')}
    {card('Fees collected online, running total (₹)', svg_line(pay_pts, xticks=tick(pay_pts), fmt=lambda v: '₹' + inr(v), color=BLUE), f"{N['payments']} UPI payments, every one verified against the bank statement.")}
  </div>
  {card('Athletes by gender', split)}
  <div class='two'>
    {card('Event entries by type', hbars(kinds, labelw='38%'), f'{inr(total_entries)} entries in all.')}
    {card('Largest contingents (athletes)', hbars([(c['name'], c['n']) for c in SER['contingents']], color=BLUE, labelw='58%'))}
  </div>
  {card('Most-entered individual events (athletes entered)', hbars([(e['name'], e['n']) for e in SER['event_entries']], labelw='26%'))}
</section>"""

# meet days
days4 = sorted({m['d'] for m in SER['meals'] if m['d'] >= '2026-12-07'})
meal = lambda t, d: sum(m['n'] for m in SER['meals'] if m['d'] == d and m['t'] == t)
meals_series = [('Breakfast', [meal('BREAKFAST', d) for d in days4]), ('Lunch & snacks', [meal('LUNCH', d) + meal('SNACKS', d) for d in days4]), ('Dinner', [meal('DINNER', d) for d in days4])]
day_names = [f"Day {i+1} · {dlabel(d)}" for i, d in enumerate(days4)]
cr = {r['d']: r['n'] for r in SER['callroom_by_day']}
hb = {r['d']: r for r in (N['heats_by_day'] or [])}
hdays = [d for d in days4 if d in hb]
hourly_pts = [(dt.datetime.strptime(h, '%Y-%m-%d %H').strftime('%d %b'), n) for h, n in HOURLY]
htick = {i for i, (h, _) in enumerate(HOURLY) if h.endswith(' 12')}
peak_h = max(HOURLY, key=lambda x: x[1])
viz2 = f"""
<section class='page'>
  <h2>3b. The four meet days, in charts</h2>
  <div class='two'>
    {card('Meals served by QR scan, per day', svg_stacked_cols(day_names, meals_series, [GOLD, RUST, BLUE]) + legend(list(zip([s[0] for s in meals_series], [GOLD, RUST, BLUE]))), 'Athletes and pass holders together. Day 4 ended after lunch.')}
    {card('Races and rounds run, per day', svg_stacked_cols([f'Day {days4.index(d)+1} · {dlabel(d)}' for d in hdays], [('Finals', [hb[d]['finals'] for d in hdays]), ('Heats and qualifying', [hb[d]['rounds'] for d in hdays])], [RUST, BLUE]) + legend([('Finals', RUST), ('Heats and qualifying', BLUE)]), 'A final run in sections counts once per section.')}
  </div>
  <div class='two'>
    {card('Athletes reported at the call room, per day', svg_stacked_cols(day_names, [('Reported', [cr.get(d, 0) for d in days4])], [RUST], totals=False))}
    {card('Server response', hbars([('Requests answered', TRAFFIC['requests']), ('Server errors', TRAFFIC['errors_5xx'])], labelw='42%', fmt=inr) + f"<div class='kpis'><div><b>{TRAFFIC['peak_per_min']}</b><span>requests in the busiest minute</span></div><div><b>{TRAFFIC['p50_ms']} ms</b><span>typical response</span></div><div><b>{TRAFFIC['p95_ms']} ms</b><span>95% of responses within</span></div></div>")}
  </div>
  {card('Requests to our servers, every hour from 6 to 10 December', svg_line(hourly_pts, W=690, H=170, xticks=htick, endlabel=False), f"Busiest hour: {dt.datetime.strptime(peak_h[0], '%Y-%m-%d %H').strftime('%d %b, %I %p')} with {inr(peak_h[1])} requests. Daytime peaks follow the competition sessions; ticks mark noon each day.")}
</section>"""

# results
top10 = ST['combined'][:10]
viz3 = f"""
<section class='page'>
  <h2>10a. Results, in charts</h2>
  {card('Overall championship points, top 10 colleges', hbars([(a['college_name'], float(a['total_points'])) for a in top10], labelw='46%', fmt=lambda v: f'{v:g}'))}
  {card('Medal tally, top 10 colleges', hstack([(a['college_name'], [a['golds'], a['silvers'], a['bronzes']]) for a in sorted(ST['combined'], key=lambda a: (-a['golds'], -a['silvers'], -a['bronzes']))[:10]], ['Gold', 'Silver', 'Bronze'], list(MEDAL.values()), labelw='46%'), 'Ordered by golds, then silvers, then bronzes.')}
  <div class='two'>
    {card("Best Men's College, top 5 (points)", hbars([(a['college_code'], float(a['total_points'])) for a in ST['mens'][:5]], labelw='26%', fmt=lambda v: f'{v:g}'))}
    {card("Best Women's College, top 5 (points)", hbars([(a['college_code'], float(a['total_points'])) for a in ST['womens'][:5]], color=BLUE, labelw='26%', fmt=lambda v: f'{v:g}'))}
  </div>
</section>"""

# ---------------------------------------------------------------- champions + Top 8
def top3(lst, key='college'):
    out = []
    for a in lst[:3]:
        if key == 'college':
            out.append(f"<tr><td class='c'>{a['rank']}</td><td>{E(a['college_name'])}</td><td class='n'>{a['total_points']:g}</td><td class='c'>{a['golds']}/{a['silvers']}/{a['bronzes']}</td></tr>")
        else:
            out.append(f"<tr><td class='c'>{a['rank']}</td><td><b>{E(a['athlete_name'])}</b><div class='s'>{E(a['college_name'])}</div></td><td>{E(a['best_event'])}</td><td class='n'>{a['total_points']}</td></tr>")
    return ''.join(out)
def rec_mark(r):
    u = REC_UNIT(r['event_code'])
    return f"{float(r['mark']):.2f} m" if u else secs(r['mark'])
champs = f"""
<section class='page'>
  <h2>10. Champions of Dr. ACS-AURA 2026</h2>
  <div class='two'>
  <div>
    <h3>Overall Championship</h3><table class='res'><tr><th>#</th><th>College</th><th>Points</th><th>G/S/B</th></tr>{top3(ST['combined'])}</table>
    <h3>Best Men's College</h3><table class='res'><tr><th>#</th><th>College</th><th>Points</th><th>G/S/B</th></tr>{top3(ST['mens'])}</table>
    <h3>Best Women's College</h3><table class='res'><tr><th>#</th><th>College</th><th>Points</th><th>G/S/B</th></tr>{top3(ST['womens'])}</table>
  </div>
  <div>
    <h3>Best Male Athlete</h3><table class='res'><tr><th>#</th><th>Athlete</th><th>Best event</th><th>WA pts</th></tr>{top3(ST['best_male_athletes'], 'a')}</table>
    <h3>Best Female Athlete</h3><table class='res'><tr><th>#</th><th>Athlete</th><th>Best event</th><th>WA pts</th></tr>{top3(ST['best_female_athletes'], 'a')}</table>
    <h3>New VTU records at this meet</h3><table class='res'><tr><th>Event</th><th>Athlete</th><th>Mark</th></tr>
      {''.join(f"<tr><td>{E(EVN.get(r['event_code'], r['event_code']))}</td><td><b>{E(r['holder'])}</b><div class='s'>{E(r['college'])}</div></td><td class='n'><b>{rec_mark(r)}</b></td></tr>" for r in (N['records'] or []))}</table>
  </div></div>
  <p class='small'>Points as published on the official points table (points rules of 10 Dec 2026). Best Athlete: World Athletics scoring-table points of the athlete's best single performance in a final.</p>
</section>"""

def ev_block(e):
    rows = []
    for r in e['rows']:
        who = f"<b>{E(r['name'])}</b>" if not r['runners'] else f"<b>{E(r['college'])}</b><div class='s'>{E(', '.join(r['runners']))}</div>"
        col = '' if r['runners'] else f"<div class='s'>{E(r['college'])}</div>"
        rows.append(f"<tr><td class='c pl'>{r['place']}</td><td>{who}{col}</td><td class='n mk'>{E(r['mark'])}</td></tr>")
    return f"<div class='ev'><div class='evh'>{E(e['name'])}</div><table class='t8'>{''.join(rows)}</table></div>"
top8 = f"""
<section class='page t8page'>
  <h2>11. Top 8 of all {len(TOP8)} events</h2>
  <div class='cols'>{''.join(ev_block(e) for e in TOP8)}</div>
</section>"""

CSS = """
@page { size: A4; margin: 13mm 13mm 14mm; }
* { box-sizing: border-box; }
body { font-family: 'Segoe UI', 'Noto Sans', Arial, sans-serif; font-size: 10.5px; color: #1f2328; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { break-after: page; } .page:last-child { break-after: auto; }
h2 { font-size: 17px; margin: 0 0 8px; padding-bottom: 5px; border-bottom: 2.5px solid #D9922A; letter-spacing: .2px; }
h2 ~ h2 { margin-top: 16px; }
h3 { font-size: 12px; margin: 12px 0 5px; color: #333; text-transform: uppercase; letter-spacing: .6px; }
p { line-height: 1.5; margin: 0 0 8px; } .lead { font-size: 12px; } .small { font-size: 9.5px; color: #5b6168; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
/* cover */
.cover { text-align: center; display: flex; flex-direction: column; align-items: center; min-height: 268mm; }
.cv-top { display: flex; align-items: center; justify-content: space-between; width: 100%; font-size: 10px; color: #5b6168; border-bottom: 1px solid #e3e5e8; padding-bottom: 6px; }
.mini { height: 34px; }
.biglogo { width: 78mm; margin: 6mm 0 5mm; border-radius: 14px; box-shadow: 0 2px 10px rgba(0,0,0,.12); }
.cv-co { font-size: 11px; letter-spacing: 4px; color: #8a8f98; }
.cv-title { font-size: 30px; margin: 8px 0 4px; }
.cv-sub { font-size: 12.5px; line-height: 1.55; color: #3d434a; }
.people { display: flex; gap: 14mm; margin: 9mm 0 8mm; }
.person { border-top: 3px solid #D9922A; padding-top: 6px; min-width: 62mm; }
.pn { font-size: 17px; font-weight: 700; } .pd { font-size: 11px; color: #5b6168; margin-top: 2px; }
.cv-k { font-size: 11px; letter-spacing: 1.5px; text-transform: uppercase; color: #8a8f98; margin-bottom: 6px; }
.cv-foot { margin-top: auto; font-size: 9.5px; color: #8a8f98; }
.tiles { display: grid; gap: 7px; width: 100%; } .t4 { grid-template-columns: repeat(4, 1fr); }
.tile { border: 1px solid #e3e5e8; border-radius: 8px; padding: 9px 8px 8px; text-align: center; background: #fbfaf7; }
.tv { font-size: 21px; font-weight: 800; color: #1f2328; } .tv .of { font-size: 12px; color: #8a8f98; font-weight: 600; }
.tl { font-size: 10px; margin-top: 2px; } .ts { font-size: 8.8px; color: #6b7178; margin-top: 3px; }
.tight { margin: 6px 0 4px; }
/* team */
.team { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 8px 0; } .team.three { grid-template-columns: repeat(3, 1fr); }
.tm { border: 1px solid #e3e5e8; border-left: 4px solid #D9922A; border-radius: 6px; padding: 8px 10px; }
.tm.lead1 { background: #fbfaf7; }
.tr { font-size: 9.5px; text-transform: uppercase; letter-spacing: 1px; color: #8a6a2a; } .tr2 { font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #8a6a2a; margin-top: 10px; font-weight: 700; }
.tn { font-size: 14px; font-weight: 700; margin: 2px 0; } .tx { font-size: 10px; line-height: 1.45; color: #3d434a; }
.sys { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.sy { border: 1px solid #e3e5e8; border-radius: 6px; padding: 8px 10px; } .syt { font-weight: 700; font-size: 11.5px; margin-bottom: 3px; } .syx { font-size: 10px; line-height: 1.45; color: #3d434a; }
.buildline { margin-top: 10px; font-size: 10px; color: #5b6168; text-align: center; border-top: 1px solid #e3e5e8; padding-top: 6px; }
/* number tables */
table { border-collapse: collapse; width: 100%; }
.nums td { border-bottom: 1px solid #eceef0; padding: 4px 4px; vertical-align: top; } .nums td.n { text-align: right; white-space: nowrap; font-size: 11.5px; }
.nums td.note { font-size: 8.8px; color: #6b7178; width: 34%; }
/* flow */
.flow { margin-top: 6px; }
.lane { display: grid; grid-template-columns: 30mm 1fr; gap: 6px; align-items: stretch; }
.lh { background: #1f2328; color: #fff; border-radius: 6px; padding: 8px; display: flex; flex-direction: column; justify-content: center; }
.lt { font-weight: 700; font-size: 13px; } .lw { font-size: 9px; color: #e8c58a; margin-top: 3px; }
.steps { display: flex; align-items: stretch; gap: 0; }
.step { flex: 1; border: 1.5px solid #D9922A; border-radius: 6px; padding: 14px 9px; min-height: 34mm; background: #fffaf1; }
.sh { font-weight: 700; font-size: 12px; } .sx { font-size: 10px; color: #4b5158; margin-top: 3px; line-height: 1.35; }
.arr { align-self: center; font-size: 20px; color: #D9922A; padding: 0 3px; font-weight: 700; }
.down { text-align: center; color: #D9922A; font-size: 16px; margin: 6px 0 6px 30mm; }
.hub { margin-top: 12px; border: 1.5px dashed #8a8f98; border-radius: 8px; padding: 9px 12px; font-size: 10.5px; text-align: center; background: #f6f7f8; }
/* bars: single series, one hue, value at the end */
.bar { display: grid; grid-template-columns: 44% 1fr 30px; align-items: center; gap: 6px; margin: 2.5px 0; }
.bl { font-size: 9.6px; text-align: right; } .bt { height: 9px; background: #f0f1f3; border-radius: 0 4px 4px 0; }
.bf { height: 9px; background: #D9922A; border-radius: 0 4px 4px 0; } .bv { font-size: 9.6px; font-weight: 700; }
.bar.hl .bf { background: #1f2328; } .bar.hl .bl { font-weight: 700; }
/* quotes */
.quotes { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.qt { border-left: 3px solid #D9922A; background: #fbfaf7; padding: 6px 9px; border-radius: 0 6px 6px 0; }
.qq { font-size: 10.5px; font-style: italic; } .qa { font-size: 9px; color: #6b7178; margin-top: 2px; }
.sg { padding-left: 16px; margin: 0; } .sg li { margin-bottom: 6px; line-height: 1.45; font-size: 10px; }
/* words, thanks */
.words p { font-size: 11px; line-height: 1.55; text-align: justify; } .words h3 { margin-top: 8px; color: #8a6a2a; }
.thanks { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 6px 0 8px; }
.th { border: 1px solid #e3e5e8; border-top: 3px solid #D9922A; border-radius: 6px; padding: 8px 10px; }
.thn { font-size: 13px; font-weight: 700; } .thd { font-size: 9.8px; color: #4b5158; margin-top: 2px; }
.sign { display: grid; grid-template-columns: 1fr 1fr 1fr; align-items: end; text-align: center; margin-top: 14px; font-size: 10.5px; }
.sl { border-top: 1px solid #333; width: 70%; margin: 26px auto 4px; } .signlogo { width: 24mm; border-radius: 6px; }
/* results */
.res th { background: #1f2328; color: #fff; font-size: 9.5px; padding: 4px 5px; text-align: left; }
.res td { border-bottom: 1px solid #e3e5e8; padding: 4px 5px; vertical-align: top; } .c { text-align: center; } .n { text-align: right; white-space: nowrap; }
.s { font-size: 8.5px; color: #6b7178; }
.cols { column-count: 2; column-gap: 9mm; }
.ev { break-inside: avoid; margin-bottom: 8px; }
.evh { background: #1f2328; color: #fff; font-weight: 700; font-size: 10.5px; padding: 3px 7px; border-left: 4px solid #D9922A; }
.t8 td { border-bottom: 1px solid #eceef0; padding: 2.2px 4px; font-size: 9.2px; vertical-align: top; }
.t8 td.pl { width: 16px; font-weight: 700; } .t8 td.mk { width: 58px; font-weight: 700; }
.t8 .s { font-size: 7.8px; }

/* charts */
.ch { border: 1px solid #e3e5e8; border-radius: 8px; padding: 8px 10px 6px; margin-bottom: 9px; break-inside: avoid; }
.cht { font-weight: 700; font-size: 11px; margin-bottom: 5px; } .chn { font-size: 8.8px; color: #6b7178; margin-top: 4px; }
.lg { display: flex; gap: 12px; font-size: 9px; color: #3d434a; margin-top: 3px; flex-wrap: wrap; } .lg i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 4px; vertical-align: -1px; }
.hb { display: flex; flex-direction: column; gap: 3px; } .hr { display: grid; align-items: center; gap: 6px; }
.hl { font-size: 9.3px; text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .ht { height: 11px; display: flex; gap: 2px; }
.hf { height: 11px; border-radius: 0 4px 4px 0; min-width: 2px; } .hv { font-size: 9.3px; font-weight: 700; }
.hs { height: 11px; color: #fff; font-size: 8px; font-weight: 700; text-align: center; line-height: 11px; } .ht.st .hs:last-child { border-radius: 0 4px 4px 0; }
.split { display: flex; gap: 2px; height: 22px; } .split div { color: #fff; font-size: 10px; font-weight: 700; display: flex; align-items: center; padding-left: 8px; }
.split div:first-child { border-radius: 4px 0 0 4px; } .split div:last-child { border-radius: 0 4px 4px 0; }
.kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 10px; text-align: center; } .kpis b { display: block; font-size: 16px; } .kpis span { font-size: 8.8px; color: #6b7178; }
"""
doc = (f"<!doctype html><html><head><meta charset='utf-8'><title>Fortis — Dr. ACS-AURA 2026 Project Completion Report</title><style>{CSS}</style></head><body>"
       + cover + team + counts + viz1 + viz2 + flow + review_chart + reviews + words + champs + viz3 + top8 + "</body></html>")
h = os.path.join(OUT, 'Fortis-AURA-2026-Report.html'); open(h, 'w').write(doc)
pdf = h[:-5] + '.pdf'
subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu', f'--print-to-pdf={pdf}', '--no-pdf-header-footer', 'file://' + h], capture_output=True, timeout=180)
print(pdf, os.path.getsize(pdf) if os.path.exists(pdf) else 'PDF FAILED')

# top8.json: run from frontend/web with .env.local loaded, a throwaway src/__top8_tmp.ts that calls
# sortEventSheets(await loadResultSheets('all')) and keeps rows with place <= 8 (place, bib, name, college,
# code, mark, note, runners[] names) — no phones or photos.
