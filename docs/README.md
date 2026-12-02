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

Printed ID-card PDFs (about 2.3 GB) are kept outside the repo, in `~/AURA-2026-print/id-cards/`.
