# AURA Athletes — Google Play submission kit

Package `in.acsce.aura.athletes`. Reuses the text in `docs/store-listings/app-store/athletes-app-store.md`.
Account type: **personal** → must pass a closed test before production (see §1).

## 1. Timeline (started 24 Nov; meet is 7–10 Dec)

| Step | What | Earliest |
|---|---|---|
| 1 | Create the app in Play Console (name, free, app) | 24 Nov |
| 2 | Build `.aab` with `athletes-production` | 24–25 Nov |
| 3 | Upload to **Closed testing** track, add ≥12 testers (email list / Google Group), send opt-in link | 25 Nov |
| 4 | Testers stay opted in **14 continuous days** | ~9 Dec |
| 5 | "Apply for production" in Console (Google review, a few days) | after 9 Dec |

Consequence: Play production **cannot be live before the meet**. For the meet distribute the APK
(`aura-athletes-prod.apk`) from the website / WhatsApp / QR; Play is for afterwards. Closed-test
testers *can* install from Play during the meet, so enrol the host-college student volunteers.
Verify the current rule in Play Console → Dashboard → "Test your app" before relying on this.

## 2. Build (GitHub runner, no EAS quota)

`.github/workflows/android-aab.yml` builds the signed `.aab` (production API) with Gradle:

```bash
gh workflow run android-aab.yml --repo ganeshak11/vtu-athletics -f variant=athletes
```

- Signed with the `APK_KEYSTORE_*` secrets, i.e. the same key as the sideloaded GitHub APKs.
  That key is the Play **upload key**; Play App Signing re-signs installs with its own key.
- versionCode = 3000 + run number for production, 2000 + run number for staging (APKs use 1000 + run number).
- Download the artifact `aura-athletes-aab` from the run. The **first** bundle must be uploaded by
  hand in Play Console; later runs can use `submit=true` (needs `EXPO_TOKEN` and
  `PLAY_SERVICE_ACCOUNT_JSON` secrets).
- Phones that sideloaded the APK must uninstall it once before installing from Play (Play installs
  are signed with Google's app-signing key).

## 3. Store listing

| Field | Value |
|---|---|
| App name (30) | AURA Athletes |
| Short description (80) | Pass, events, call room alerts and live results for Dr. ACS-AURA 2026. |
| Full description (4000) | Same as the App Store description |
| Category | Sports |
| Contact email / website | your email; https://acse-aura.vercel.app |
| Privacy policy | https://acse-aura.vercel.app/privacy |
| Free / ads | Free, no ads |

### Graphics (ready in `docs/store-listings/play-store/graphics/`)
- **App icon 512×512**: `play-icon-512.png` (same art as the app icon: the website torch flame + track lanes on the app navy).
- **Feature graphic 1024×500**: `feature-graphic-1024x500.png`.
- **Phone screenshots**: `01-login.png` … `06-stay.png`, 1080×2160 (2:1), cropped from the App Store set.

## 4. App content declarations

- **Privacy policy**: URL above.
- **Ads**: No.
- **App access**: login required → give reviewers a demo bib + date of birth (production: a consenting
  host-college athlete; staging demo logins are in `docs/private/logins/staging-demo.stag.md`).
- **Content rating**: questionnaire, answer "No" throughout → rated for everyone.
- **Target audience**: 18+ (college students). Not directed at children.
- **News app / COVID / government**: No. (Do not claim government affiliation; VTU is a university.)
- **Data safety**:
  - Collected: User ID (bib number), Device ID (push token), Date of birth.
  - All used for App functionality, linked to user, not shared, not for ads.
  - Encrypted in transit: Yes (HTTPS). Deletion: by request via support page.
- **Permissions to justify**: camera (scan ID-card QR), notifications, exact alarms
  (`SCHEDULE_EXACT_ALARM`, for call room reminders). Exact-alarm apps must declare a core use in the
  "Permissions declaration" form: "countdown reminders for athletes' call room reporting time".
- **Developer verification / org name**: institution branding from a personal account can be queried;
  keep a Principal's authorisation letter handy (same as the Apple note).
