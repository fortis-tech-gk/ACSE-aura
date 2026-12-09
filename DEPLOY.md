# Deploying AURA 2026 (VTU SportsOS)

One page for shipping every part of the system to **staging** and **production**.
No secrets live in this file: keys and passwords stay in the `.env` files, Secret Manager,
Vercel and Expo.

## The 4 modules at a glance

| Module | Code | Staging | Production | How it ships |
|---|---|---|---|---|
| **1. Database** | `supabase/migrations/` | Supabase project `zivnurzq…` | Supabase project `mrqkwhrm…` | Run each new migration file by hand, in number order |
| **2. API** (for the apps) | `backend/` | Cloud Run `aura-api-staging` → https://aura-api-staging-wgebilkjsa-el.a.run.app | Cloud Run `aura-api` → https://aura-api-1080803822966.asia-south1.run.app | `backend/deploy-cloudrun.sh` (by hand) |
| **3. Website** | `frontend/web/` | https://vtu-athletics.vercel.app | https://acse-aura.vercel.app | `git push`: `origin` → staging (GitHub Action), `fortis` → production (Vercel) |
| **4. Mobile apps** (Athletes, Officials) | `frontend/mobile/` | `athletes-demo`, `officials-demo` APKs; `athletes-store-staging` (App Store review) | `athletes-production`, `officials-production` (stores); `*-preview` APKs | `eas build` (by hand) |

Git remotes:

| Remote | Repository | Deploys |
|---|---|---|
| `origin` | `ganeshak11/vtu-athletics` | Staging website (GitHub Action `deploy-staging.yml`) |
| `fortis` | `fortis-tech-gk/ACSE-aura` | Production website (Vercel Git integration on that repo) |

## Order of a release

Always ship in this order. Each step only adds things the next step may use, so a
half-finished release never breaks what is live.

1. **Checks:** audit suite, type-checks, lint, website build (below).
2. **Database:** new migrations.
3. **API:** Cloud Run.
4. **Website:** push.
5. **Apps:** build, only when `frontend/mobile/` changed.

Do it on **staging first**, try it there, then repeat on production.

---

## 0. Checks before any deploy

```bash
bash scripts/audit/run.sh
```

Must end with `TOTAL: 0 failing check(s)`. It needs Docker and runs on a throwaway local database, never staging or production.

```bash
(cd backend && npx tsc --noEmit -p .) && (cd frontend/mobile && npx tsc --noEmit -p .) && (cd frontend/web && npx tsc --noEmit -p .)
```

```bash
npm --prefix frontend/web run lint
```

```bash
npm --prefix frontend/web run build
```

Lint must show `0 errors` (warnings are fine).

---

## 1. Database (Supabase migrations)

There is no migration runner: each file in `supabase/migrations/` is run once, in number
order. Most are written to be safe to re-run, but don't count on it — keep the ledger at the
bottom of this file up to date.

Skip the `college_credentials_*.sql` files in that folder; they are git-ignored one-off data loads.

### Staging

The connection string is `SUPABASE_DB_URL` in `frontend/web/.env.stag`.

```bash
STAG_DB=$(grep '^SUPABASE_DB_URL' frontend/web/.env.stag | cut -d= -f2- | tr -d '"')
```

```bash
psql "$STAG_DB" -v ON_ERROR_STOP=1 -1 -f supabase/migrations/0040_example.sql
```

`-1` runs the whole file in one transaction: if anything fails, nothing is applied.

**Reset staging with fresh demo data.** This wipes staging. Don't do it while Apple is reviewing the app, because it changes every login. It writes the new logins to `docs/private/logins/staging-demo.stag.md`.

```bash
python3 scripts/staging/seed_demo.py --yes-reset-staging
```

### Production

Either paste the file into **Supabase dashboard → SQL Editor** (production project) and Run,
or use psql with the production connection string (Supabase dashboard → Connect):

```bash
psql "$PROD_DB" -v ON_ERROR_STOP=1 -1 -f supabase/migrations/0040_example.sql
```

**Before production:** the same file must already have run cleanly on staging, and the
audit suite must pass with it.

**Rollback:** there are no down-migrations. Fix forward with a new migration.

---

## 2. API (Cloud Run, Mumbai)

Needs `gcloud` signed in as the project owner account (`gcloud auth login`), project
`aura-2026-514120`. The script builds from `backend/`, deploys, and prints a health check.

### Staging

```bash
cd backend && AURA_ENV=staging ./deploy-cloudrun.sh aura-2026-514120
```

### Production

```bash
cd backend && ./deploy-cloudrun.sh aura-2026-514120
```

**Sizing (26 Nov, budget up to ₹30,000):** CPU is always on (`--no-cpu-throttling`) so
send-and-forget pushes always finish. Normal: production keeps 1 warm instance (max 20, 512 MiB);
staging scales to zero. ~₹150/day for production.

**Meet days — morning of 6 Dec (PED swaps start) through 10 Dec**, sized for ~4000 athletes:
10 warm instances, up to 60, 2 vCPU / 2 GiB each. Resize the running service (about a minute, no rebuild):

```bash
cd backend && ./deploy-cloudrun.sh aura-2026-514120 --resize-meet
```

A code deploy during the meet must keep the meet sizing: `./deploy-cloudrun.sh aura-2026-514120 --meet`.

**After the meet**: `./deploy-cloudrun.sh aura-2026-514120 --resize-normal`.

**Database for the meet:** the production Supabase project runs the smallest compute (60
connections, 224 MB cache). Before 6 Dec, raise it in Supabase → Project Settings → Compute and
Disk (Medium or larger) and lower it again after 10 Dec.

**First time only** (stores JWT / QR / Supabase secrets in Secret Manager, typed in the terminal):

```bash
cd backend && ./deploy-cloudrun.sh aura-2026-514120 --init-secrets
```

For staging, put `AURA_ENV=staging` in front.

**Check it:** the script prints `Health: {"status":"healthy","database":"connected",…}`. Also:

```bash
curl -s https://aura-api-1080803822966.asia-south1.run.app/health
```

**Rollback:** send traffic back to the previous revision.

```bash
gcloud run revisions list --service aura-api --region asia-south1 --project aura-2026-514120
```

```bash
gcloud run services update-traffic aura-api --region asia-south1 --project aura-2026-514120 --to-revisions=REVISION_NAME=100
```

For staging the service is `aura-api-staging`.

### PED alerts tick (Cloud Scheduler)

Cloud Run scales to zero, so the PED call room alerts (30 / 20 / 10 min, DNS, results) are driven by the
Cloud Scheduler job **`ped-alerts-tick`** (asia-south1, every minute, Asia/Kolkata). It POSTs to
`/api/internal/ped-alerts/tick` with the header `X-Cron-Secret`, which must equal the `PED_CRON_SECRET`
secret (staging: `PED_CRON_SECRET_STAGING`). The deploy script passes the secret to the service.

```bash
gcloud scheduler jobs describe ped-alerts-tick --location asia-south1 --project aura-2026-514120
```

If you change the secret, add a new version and update the job's header too, or every tick gets 403:

```bash
gcloud secrets versions add PED_CRON_SECRET --project aura-2026-514120 --data-file=-
```

```bash
gcloud scheduler jobs update http ped-alerts-tick --location asia-south1 --project aura-2026-514120 --update-headers "X-Cron-Secret=$(gcloud secrets versions access latest --secret PED_CRON_SECRET --project aura-2026-514120)"
```

There is no staging job (the staging API only runs its in-process timer while an instance is up).

### Logs and meet numbers (set up 27 Nov)

**Every API request is one structured log line** (`backend/src/middleware/request-log.ts`): route
(ids replaced by `:id`), status, time taken, role, a hash of the login (`device`), the offline scan
id and meal for food scans, and `errorText` on a failure. Never bodies, tokens, names, PINs or phone
numbers. Find a problem in **Logs Explorer** (project `aura-2026-514120`):

```
resource.labels.service_name="aura-api" AND severity=ERROR
resource.labels.service_name="aura-api" AND jsonPayload.route="/api/catering/scan" AND jsonPayload.status>=400
resource.labels.service_name="aura-api" AND jsonPayload.scanId="<scan id from the app's history>"
```

**Kept for good in BigQuery.** Cloud Logging keeps logs 30 days. The sink `aura-api-logs` copies
every log line of `aura-api` and `aura-api-staging` into dataset `aura_logs` (Mumbai):
`run_googleapis_com_requests` (Cloud Run's record of every request) and `run_googleapis_com_stdout`
(our lines). Each API start writes one `type = 'schema'` line with every field, so BigQuery has all
columns before real traffic (a line that brings a new column can otherwise be held back or lost).

**Alert:** policy "AURA API (production): server errors" e-mails the project owner account when
production returns more than 10 server errors (5xx) in 5 minutes.

**The numbers after the meet:**

```bash
psql "$PROD_DB" -X -f scripts/reports/meet_numbers.sql
```

```bash
bq --project_id=aura-2026-514120 query --use_legacy_sql=false < scripts/reports/meet_traffic.bq.sql
```

The first is the database (athletes, colleges, fees, heats, results, meals per day and per minute,
hostel, passes). The second is traffic (requests per day, peak and average per minute, busiest
minutes, latency p50/p95, busiest routes, roles and devices, every server error, good-minute %).
Also save a copy of the production database after the meet (`pg_dump`) before it is resized or reset.

---

## 3. Website (Vercel)

Vercel environment variables (both projects) must include `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY` and **`SUPABASE_SERVICE_ROLE_KEY`**. Since row-level security is
on (migration 0036), the site shows no data without the service-role key.

### Staging

Push to `origin`. The GitHub Action `deploy-staging.yml` builds and deploys to Vercel. It only runs when `frontend/web/**` changed.

```bash
git push origin main
```

To redeploy without a new commit:

```bash
gh workflow run deploy-staging.yml --repo ganeshak11/vtu-athletics
```

### Production

Push the same `main` to the production repository. Vercel deploys it automatically. Confirm that once in the Vercel dashboard: project connected to `fortis-tech-gk/ACSE-aura`, production branch `main`.

```bash
git push fortis main
```

**Check it:** open https://acse-aura.vercel.app/results — the championship tables must list the colleges.

**Rollback:** Vercel dashboard → Deployments → previous deployment → **Promote to Production**.

---

## 4. Mobile apps (Expo EAS)

Run from `frontend/mobile/`. Always put **`EAS_NO_VCS=1`** in front, so files git doesn't track (e.g. `docs/` with phone numbers) are never uploaded. Expo account: `ganesh_a_k_11` (`npx eas-cli whoami`).

Which API each build talks to is fixed **at build time** by its profile (`eas.json`):

| Profile | App | API | Output | Use |
|---|---|---|---|---|
| `officials-demo` | Officials | staging | APK | Rehearsal tablets |
| `athletes-demo` | Athletes | staging | APK | Rehearsal phones |
| `athletes-store-staging` | Athletes | staging | store build | App Store review (staging logins) |
| `officials-preview` | Officials | production | APK | Meet-day tablets (sideloaded) |
| `athletes-preview` | Athletes | production | APK | Testing against production |
| `officials-production` | Officials | production | AAB (Play) | Play Store |
| `athletes-production` | Athletes | production | AAB / IPA | Play Store / App Store |

### Staging (rehearsal)

```bash
cd frontend/mobile && EAS_NO_VCS=1 npx eas-cli build -p android --profile officials-demo --non-interactive --no-wait
```

```bash
cd frontend/mobile && EAS_NO_VCS=1 npx eas-cli build -p android --profile athletes-demo --non-interactive --no-wait
```

The APK link appears on the build page (expo.dev → project → Builds), or:

```bash
cd frontend/mobile && npx eas-cli build:list --limit 3
```

### Production

The officials app is Android-only, installed on the meet's own tablets:

```bash
cd frontend/mobile && EAS_NO_VCS=1 npx eas-cli build -p android --profile officials-preview --non-interactive --no-wait
```

Athletes app for the stores (`autoIncrement` raises the build number; bump `version` in `app.config.js`, e.g. to 1.0.1, for a new store release):

```bash
cd frontend/mobile && EAS_NO_VCS=1 npx eas-cli build -p android --profile athletes-production --non-interactive --no-wait
```

```bash
cd frontend/mobile && EAS_NO_VCS=1 npx eas-cli build -p ios --profile athletes-production --non-interactive --no-wait
```

```bash
cd frontend/mobile && npx eas-cli submit -p android --profile athletes-production --latest
```

```bash
cd frontend/mobile && npx eas-cli submit -p ios --profile athletes-production --latest
```

The App Store listing text and the reviewer notes are in `docs/store-listings/app-store/athletes-app-store.md`.

**Rollback:** an installed app can't be pulled back. Reinstall the previous APK from its EAS build page, or publish a fixed build. An app needs a new build when `frontend/mobile/` changes. A change in the API, website or database alone doesn't need one.

---

## Release checklist (copy for each release)

- [ ] `scripts/audit/run.sh` passes; type-checks, lint, website build pass
- [ ] Staging: migrations → API → `git push origin main` → app builds (if mobile changed)
- [ ] Tried on staging (website + officials app + athletes app)
- [ ] Production: migrations → API → `git push fortis main` → app builds (if mobile changed)
- [ ] Checked: `/health` on the API, `/results` on the website
- [ ] Migration ledger below updated

## Migration ledger

| Migration | Staging | Production |
|---|---|---|
| 0001–0032 | ✅ | ✅ |
| 0033 fair heat draw | ✅ | ✅ |
| 0034 results ranking, ties, limits | ✅ | ✅ |
| 0035 scanner eligibility | ✅ | ✅ |
| 0036 row-level security | ✅ | ✅ |
| 0037 reserve substitution | ✅ | ✅ |
| 0038 result change log | ✅ | ✅ |
| 0039 function privileges | ✅ | ✅ |
| 0040 20 km walk, decathlon, heptathlon events | ✅ | ✅ rows already present, not run |
| 0041 relay teams built from athlete-form nominations | ✅ | ✅ |
| 0045 decathlon / heptathlon scoring (World Athletics tables) | ✅ | ✅ |
| 0046 substitute athlete keeps events, photo, DOB, phone, Aadhaar | ✅ | ✅ |
| 0042–0044, 0047–0052 | ✅ | ✅ (not logged at the time; confirmed 2026-11-26 by schema comparison) |
| 0053 PED login in the athletes app | ✅ 2026-11-26 | ✅ 2026-11-26 |
| 0054 college check-in (one scan per college) | ✅ 2026-11-26 | ✅ 2026-11-26 |
| 0055 re-sync functions after 0001–0018 were re-run on production | ✅ 2026-11-26 (no-op) | ✅ 2026-11-26 |
| 0056 Mixed relay max 3 nominations per squad (DB) | ✅ 2026-11-27 | ✅ 2026-11-27 (+ history row) |
| 0057 passes for ACS faculty / PEDs / volunteers / officials (`delegates`) | ✅ 2026-11-27 | ✅ 2026-11-27 (+ history row) |
| 0058 heats for 800m / 1500m | ✅ | ✅ (+ history row) |
| 0059 athletes' meal-scan reply exactly as before 0057 | ✅ 2026-11-27 | ✅ 2026-11-27 (+ history row) |
| 0067 team staff details from the public form `/team-staff` (`team_staff_entries`) | ✅ 2026-12-02 | ✅ 2026-12-02 (+ history row) |
| 0068 high jump and pole vault always one straight final, no heats (`generate_heat_draw`) | ✅ 2026-12-02 | ✅ 2026-12-02 (+ history row) |
| 0070 referee decides heats / qualifiers for 1500m and longer | ✅ 2026-12-03 | ✅ 2026-12-03 (+ history row) |
| 0060–0066, 0069 (eight divisions, fee snapshots, event records, best athlete sum, field heats then final, staff division / hostel lock, records seed, athlete disqualified) | ✅ | ✅ (+ history rows; not logged here at the time, confirmed 2026-12-04 by schema comparison: 0 differences) |
| 0071 800m–10000m mass races, at most 25 per heat; 20km walk / half marathon one race | ✅ 2026-12-04 | ✅ 2026-12-04 (+ history row; schema comparison 0 differences) |
| 0072 decathlon / heptathlon discipline slots over two days (`combined_event_slots`); call room 45 min before every event | ✅ 2026-12-04 | ✅ 2026-12-04 (+ history row; schema comparison 0 differences) |

**Never re-run an old migration file.** Re-running 0001–0018 on production on 26 Nov silently put back the
oldest versions of 10 functions (points, standings, field ranking, call room, check-in, payment trigger);
0055 repaired it. After any production migration, compare the two databases (function bodies, columns,
triggers, indexes, constraints, policies, grants) — they must have 0 differences. The queries are in
`docs/private/audit/e2e-audit-2026-11-26.md` §6.

## Deploy log

| Date | Module | Where | Version | Note |
|---|---|---|---|---|
| 2026-11-16 | API | staging | `d27d0f9` | revision `aura-api-staging-00003-qd8` |
| 2026-11-16 | Officials app | staging | `d27d0f9` | `officials-demo` build `99d10efa…` |
| 2026-11-21 | API | staging | decathlon / heptathlon | revision `aura-api-staging-00009-dkr` |
| 2026-11-21 | API | production | decathlon / heptathlon | revision `aura-api-00010-n4v` |
| 2026-11-21 | Database | staging + production | 0046 | substitute athlete migration |
| 2026-11-26 | Database | staging + production | 0053, 0054 | PED app, college check-in |
| 2026-11-26 | Database | production + staging | 0055 | re-sync of 13 functions + withdrawn-status check; schema and grants now identical to staging |
| 2026-11-26 | Database | production | history | `supabase_migrations.schema_migrations` marked 0023–0055 applied (the Supabase GitHub integration had replayed 0001–0022; GitHub auto-deploy being turned off) |
| 2026-11-26 | API | production | `46158bc` | revision `aura-api-00025-wgc`, normal sizing (min 1 / max 20 / 512 MiB); health 200, `ped-alerts-tick` 200 |
| 2026-11-26 | Website | production | `46158bc` | payments desk decides the shown receipt |
| 2026-11-27 | API | staging | `ae0e961` | revision `aura-api-staging-00020-82n` (audit follow-ups) |
| 2026-11-27 | Database | production | 0056 | existing over-cap squads untouched: NHCE Men and AIET Men have 4 Mixed nominees each (organisers to decide) |
| 2026-11-27 | Website | production | `5e2cbda` | audit follow-ups (`ae0e961`): POST-only forms, payment status sync, upload checks |
| 2026-11-27 | API | production | `5e2cbda` | revision `aura-api-00027-rkv`, normal sizing; venue login limits, finalize guard, standings cache, staff deactivation; schema = staging (0 differences) |
| 2026-11-26 | API | production | `ea5b927` | revision `aura-api-00014-pkt` (roll call, photo finish, PED app, college check-in) |
| 2026-11-26 | API | production | `PED_CRON_SECRET` | revision `aura-api-00015-8f2`; Cloud Scheduler `ped-alerts-tick` every minute |
| 2026-11-26 | API | staging | `65bbc42` | revision `aura-api-staging-00014-fl6` (with `PED_CRON_SECRET_STAGING`) |
| — | Website | production | still `700e1d5` | not deployed (unchanged) |
| 2026-11-27 | Database | production + staging | 0057, 0059 | non-athlete passes; check_in_college / process_accreditation_scan unchanged (diffed before/after), meal scan adds the pass branch only |
| 2026-11-27 | API | staging | `3ed6852` | revision `aura-api-staging-00022-dtv`; pass in roster + typed pass number served once, refused twice |
| 2026-11-27 | API | production | `3ed6852` | revision `aura-api-00029-r4z`, normal sizing (min 1 / max 20 / 512 MiB); health 200 |
| 2026-11-27 | Website | staging + production | `3ed6852` | passes: `/admin/officials`, `/squad/faculty` (PED Passes), template download |
| 2026-11-27 | API | staging | request logs | revision `aura-api-staging-00025-4ng`; failed food scan found in BigQuery by its scan id |
| 2026-11-27 | API | production | request logs | revision `aura-api-00030-kxn`, normal sizing; lines reach BigQuery in ~10 s |
| 2026-11-27 | Logging | project | sink + alert | sink `aura-api-logs` → BigQuery `aura_logs`; alert "AURA API (production): server errors" (>10 5xx / 5 min) |
| 2026-12-02 | Database | staging + production | 0067 | `team_staff_entries` for the public team-staff form; new table only, nothing existing changed |
| 2026-12-04 | API | staging | 0071 | revision `aura-api-staging-00035-24m` |
| 2026-12-04 | API | production | 04eb569 + 0071 only | revision `aura-api-00038-5xh`; replaced 2 min later by `aura-api-00039-vs2` |
| 2026-12-04 | API | production | `50eb05c` backend (0071 + athletes web app API) | revision `aura-api-00039-vs2`, live; VAPID secrets mounted; source checked against the repo |
| 2026-12-04 | Officials app | staging + production | OTA | max 25 per heat |
| 2026-12-04 | Athletes app | staging + production | OTA (`50eb05c`) | rules / technical help / injury & Call 108 screens; update groups `8c072aa4` (staging), `814b4b47` (production) |
| 2026-12-04 | Website | staging + production | `bb760d4` | AURA Athletes web app at `/athlete` (iPhones without the app), web push; staging site uses the staging API |
| 2026-12-04 | API | staging | `e63ea78` | revision `aura-api-staging-00037-hrh` (photo finish manual mode fixes) |
| 2026-12-04 | API | production | `e63ea78` | revision `aura-api-00040-x97`, normal sizing |
| 2026-12-04 | Officials app | staging + production | OTA `e63ea78` | manual mode: attendance-only call room, referee message |
| 2026-12-04 | Database | staging + production | 0072 | decathlon / heptathlon slots (Tue 8 + Wed 9 Dec), call room 45 min for all 77 rounds |
| 2026-12-04 | API | staging + production | `2e24a75` | staging `aura-api-staging-00040-t5h` (then min 1 for the test); production `aura-api-00042-xrf` with `--meet` (10 warm / 60 / 2 vCPU) |
| 2026-12-04 | Website | staging + production | `2e24a75` | public schedule call rooms 45 min; admin schedule lists the combined-event slots |
| 2026-12-06 | Athletes app | staging + production | OTA `20a2057` | March Past Order screen (More + PED home); update groups `97ecb4b9` (staging), `77235a6e` (production) |
| 2026-12-06 | Website | staging + production | `e66579b` | `/athlete/march-past` (More + PED page); API and database unchanged (API `aura-api-00045-s85` / `aura-api-staging-00045-pqj` already have `f357d10`, 0075 on both) |
| 2026-12-06 | Database | staging + production | 0076 | relay runners open until 1 h before the relay's call room (reserves still 22:00 the day before); prod history row inserted |
| 2026-12-06 | API | staging + production | `d3bc9ec` | production `aura-api-00046-ck6` with `--meet`; staging `aura-api-staging-00046-hd9` (min 1 restored → `00047-j2b`) |
| 2026-12-06 | Website + Athletes app | staging + production | `d3bc9ec` | PED relay hint text; OTA groups `afd3dae9` (staging), `8bd38746` (production) |
| 2026-12-06 | Database | staging + production | 0077 | `heats.premade`, `sync_premade_heats`, `close_premade_heats` (start-list heats, DNS at the start time); prod history row inserted |
| 2026-12-07 | Database | staging + production | 0078 | `open_roll_call` takes paid athletes not yet accredited (college not checked in) — Day 1 decision; prod history row inserted |
| 2026-12-07 | Database | staging + production | 0079 | `close_premade_heats` refuses the automatic close (no official): roll calls end only with the call room's "Close roll call" button; prod history row inserted |
| 2026-12-07 | Database | staging + production | 0080 | call room trigger accepts paid athletes not yet accredited (only WITHDRAWN refused) — Close roll call failed on 10000M-M; prod history row inserted |
| 2026-12-07 | Officials app | production | `8258666` | "Close roll call" button; OTA group `26730c0e` (production). API `8258666` production `aura-api-00048-ksv` with `--meet` (6:10 IST) |
| 2026-12-07 | API | staging + production | `298aeba` | production `aura-api-00047-mb2` with `--meet`; staging `aura-api-staging-00048-bzw`; start-list tick, Prepare heats refused (combined excepted) |
| 2026-12-07 | Officials app + Website | staging + production | `298aeba` | Prepare heats removed, heat/lane on the roll call; OTA groups `37d271b8` (staging), `d740a961` (production); photo-finish desk: vendor decides next rounds |
| 2026-12-07 | Data | production | — | Day 1 start list loaded (53 premade heats, 621 entries, scripts/meet/load_start_list.py + day1_extras.json); photo_finish_mode = MANUAL (staging too) |
| 2026-12-07 | DB + API + Website | staging + production | `e1a5ac0` | migration 0081 `push_broadcasts` (prod history row added); production `aura-api-00049-c55` with `--meet`, staging `aura-api-staging-00049-dmp`; admin **Send Notification** page `/admin/notifications` |
| 2026-12-07 | DB + API | production | `1639e83` | migration 0082 `ped_deadline_overrides` (history row added; staging pending, no IPv6); 4x100m M+W relay runners reopened until 11:04 IST; production `aura-api-00050-rw8` with `--meet` |
| 2026-12-07 | DB | staging + production | (this commit) | migration 0083 `meals_without_checkin`: athletes of a paid college eat without check-in (history row added); officials app offline 'College not checked in' food refusal removed |
| 2026-12-07 | Officials app | production | `d9677f0` | OTA group `a758c90b-4381-45eb-a304-d40eb9b84622` (runtime 1.0.0, android): food scans no longer refuse athletes whose college is not checked in |
| 2026-12-07 | API + Website + Athletes app | production | `dde4fee` | PEDs see all results + standings: `GET /api/ped/results/all`; production `aura-api-00051-w82` with `--meet`; website via fortis (`9860b89`); athletes OTA group `4dbff265-f984-40a6-ae33-1844b0d6ea01` (production); staging API `aura-api-staging-00050-sgs` (no staging OTA) |
| 2026-12-07 | DB + API | staging + production | `13ed670` | migration 0084 `mixed_relay_open_runners` (history row added; teams added for VCET, UBDTCE, MCEM, AMCCE, CMRIT): mixed relay call room takes any 4 of a college, max 2 men + 2 women, per round; production `aura-api-00052-8v8` with `--meet`; staging API not deployed (tested with a local API against staging) |
| 2026-12-07 | DB + API | staging + production | `4af37b2` | migration 0085 `mixed_relay_like_other_relays` undoes 0084 (history row added; functions identical to before 0084; 5 empty teams removed): mixed relay reports like every other relay; production `aura-api-00053-fbx` with `--meet` |
| 2026-12-08 | API + Website + Athletes app | staging + production | `138adf1` | PED results include running heats (LIVE badge, `08c1c59`); PED back button stays in the app + PED Settings (updates, help, log out); production `aura-api-00054-h8z` with `--meet`, staging `aura-api-staging-00051-cpn`; website via fortis; athletes OTA group `78f9200f-dbac-462b-8ffa-3a84b1618aad` (production) |
| 2026-12-08 | DB | staging + production | (this commit) | migration 0087 `mixed_relay_one_runner` (prod history row added): a Mixed Relay team with even 1 registered runner is on the roll call and may report (was 4); other relays still need 4. Live roll call refreshed at 12:45 IST: HNNCE (2) + EWCE (3) added. The 0086 draft (college-wide scan, scoring, team deletes) is NOT applied. No API deploy needed. |
| 2026-12-08 | Website + Athletes app | production | `9906349` | Share the app (More tab) + notification prompt asks again (settings link if denied); website via fortis; athletes OTA group `e7605912-8ac6-46f4-83bf-5ec0c70edf97` (production, runtime 1.0.0, android) |
| 2026-12-08 | DB + Website + Athletes app | staging + production | `549a235` | migration 0088 `mixed_relay_men_first` (prod history row added): mixed 4x400m order M-W-M-W (was W-M-W-M); 145 set legs swapped 1<->2, 3<->4 on prod; PED Relays + rules text; website via fortis; athletes OTA group `01eb23a1-d039-47e2-8185-0aa5ba88006b` (production) |
| 2026-12-08 | DB + API + Website + Athletes app | staging + production | `9089758` | migration 0089 `push_broadcast_open_screen` (prod history row added): admin Send Notification has "Tapping it opens" (Order of Events / My Events) + "Semis & Finals" quick message; API aura-api-00055-xgl (--meet), staging aura-api-staging-00052-hn7; website via fortis; athletes OTA group `d4bab7a8-41a9-47fa-b017-5f7b739f5a40` (production, runtime 1.0.0, android) |
| 2026-12-08 | DB + API + Website + Athletes app | staging + production | `77deb42` | migration 0090 `feedback` (prod history row added): `meet_feedback` + `app_feedback`, open_screen 'feedback'; public `/feedback` (Dr. ACS meet form), app feedback for athletes + PEDs (app, `/athlete/feedback`, `/feedback-ped`), pop-up on app open (later = 5 h), `/admin/feedback`; API `aura-api-00056-4n4` (--meet), staging `aura-api-staging-00053-lxc`; website via fortis; athletes OTA groups `dac784d6` (staging), `9588fe5e-57c0-42da-a7d1-467add85c744` (production) |
| 2026-12-09 | DB + Website | staging + production | (this commit) | migration 0091 `meet_feedback_roles` (prod history row added): /feedback roles Volunteer + Supporting staff |
