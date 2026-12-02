# docs/

| Folder | What's in it | In git? |
|---|---|---|
| `engineering/` | How the system is built: `architecture.md`, `ota-updates.md`, `android_plan.md` | yes |
| `engineering/history/` | Early plans and audits kept for reference (`plan.md`, `13_day_plan.md`, PRD, implementation audit) | yes |
| `engineering/testing/` | Staging test logs | yes |
| `meet-reference/` | Official papers: Order of Events, AIU qualifying standards, transport routes, registered colleges | yes |
| `meet-reference/rules/` | VTU rules (`vtu_rules.txt` has the amendments), brochure, meet information, invite letter | yes |
| `meet-reference/score-sheets/` | AFI score sheets the officials app copies | yes |
| `store-listings/` | App Store and Play Store text and screenshots | yes |
| `design/` | Pass mockups, certificate sample, Excel templates, registration demo video | yes |
| `samples/` | Example reports made from staging / mock data | yes |
| `private/` | **Never committed** (`docs/private/` in `.gitignore`). Logins, contacts, audits, divisions, finance, exports, live reports | no |

## private/

| Folder | What's in it |
|---|---|
| `logins/` | College and staff credentials, `*.prod.md` desk logins, `*.stag.md` staging demo logins (written by `scripts/staging/`) |
| `contacts/` | PED phones, principal emails, college addresses, management details, contact-update SQL |
| `audit/` | Security / end-to-end audit write-ups |
| `divisions/` | The 8 VTU division lists and the proposed mapping |
| `finance/` | Invoices, fee snapshots |
| `reports/` | Output of `scripts/reports/` (registration status, not-registered list, contacts overlay, staging results) |
| `exports/` | Admin exports (athletes, entries, squads, finance, accommodation, march past) |
| `result-sheet-samples/` | Printed result sheet samples |

**Rule:** anything with a phone number, email, login, or athlete details goes under `private/`. The repo is public.

## Where the logins and keys are

None of these files are in git. This only says where to look.

### Logins (`docs/private/logins/`)

| File | What | Env |
|---|---|---|
| `College Login Credentials 2026-27.xlsx` | College PED passphrases | prod |
| `Staff Login Credentials.md`, `staff_credentials_update.sql` | Staff / admin logins | prod |
| `all-logins.prod.md` | Every desk login in one file | prod |
| `referees.prod.md`, `accreditation-callroom.prod.md`, `food-counters.prod.md`, `hostel-wardens.prod.md` | One file per desk | prod |
| `staging-demo.stag.md` | Demo logins and PINs (written by `scripts/staging/seed_demo.py`) | staging |
| `staging-meetday.stag.md` | Meet-day demo logins (written by `scripts/staging/seed_meetday.py`) | staging |
| `staging-demo-stages.stag.md` | Stage-demo logins (written by `scripts/staging/seed_stage_demo.py`) | staging |

### Database and API keys (`.env` files)

| File | Env | What |
|---|---|---|
| `.env.prod-db` (repo root) | prod | `PROD_DB`: psql connection string, used to apply migrations |
| `frontend/web/.env.stag` | staging | Supabase URL, anon + service-role keys, session secret, `SUPABASE_DB_URL` (psql) |
| `frontend/web/.env.local` | **prod** | Supabase URL, anon + service-role keys, session secret |
| `backend/.env` | **prod** | JWT secret, Supabase URL, anon + service-role keys |
| `frontend/mobile/google-services.json` | — | Firebase (FCM push) config for Android |
| `prototype/.env.local` | old | Leftover prototype project, not used |

`frontend/web/.env.local` and `backend/.env` point at **production**. Running the web app or the API locally
reads and writes live meet data. To run against staging, copy `frontend/web/.env.stag` over `.env.local` first.

The Firebase admin key and the Cloud Run secrets (`PED_CRON_SECRET` and the rest) are not in the repo:
they are in Google Cloud project `aura-2026-514120`.

Printed ID-card PDFs (about 2.3 GB) are kept outside the repo, in `~/AURA-2026-print/id-cards/`.
