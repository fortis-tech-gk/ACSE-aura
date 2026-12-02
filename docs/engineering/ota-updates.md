# Over-the-air updates (EAS Update) - AURA apps

Set up 1 Dec 2026. After ONE new build that contains `expo-updates`, JavaScript-only changes reach installed apps
without building or installing an APK. Build and test in parallel: push code, publish an update to the **staging**
channel, check it on a test phone, then publish the same code to **production**.

## One-time: a build that can receive updates
Apps built before 1 Dec 2026 do NOT have `expo-updates`. Build once more (GitHub "Build Android APKs" workflow, or the Play
bundle), install it, and from then on use updates. The workflows set `UPDATE_CHANNEL` (staging APKs -> `staging`,
production APKs -> `production`); the app looks for an update at start-up and applies it on the next start.

## Publish an update (from frontend/mobile)
```bash
npm run ota:athletes:staging   -- "what changed"
npm run ota:officials:staging  -- "what changed"
npm run ota:both:staging       -- "what changed"
npm run ota:both:production    -- "what changed"     # after it worked on staging
```
`scripts/ota.sh` exports the bundle with the right API address (staging or production, from `eas.json`) and publishes it to the
channel's branch. Needs `eas login` (account ganesh_a_k_11). Android only (the officials app is Android-only; iOS athletes
would need `--platform ios` added).

## What an update can and cannot do
* JS/TypeScript, screens, layouts, text, API calls, assets: **yes**.
* New or upgraded native libraries, permissions, icons, `app.config.js` native settings, a new Expo SDK: **no** - build a new
  APK and bump `version` in `app.config.js` / `package.json`. The runtime version follows `version`, so an old APK never receives
  JS that needs newer native code (it simply stays on its last compatible update).
* Server changes are separate (Cloud Run deploy); an update only changes the app.

## How apps pick it up
* Check at start-up, download in the background, **apply on the next start** (never mid-scan / mid-result).
* Settings (athletes) and "Saved on this phone" (officials) have an **App updates** card: version, update id, channel and a
  "Check for updates" button that fetches and restarts right away.
* Roll back: publish the previous commit again, or `eas update:republish`. Check which update an app runs on the card.

## Meet-week rules
* Staging first, always. Production updates only after a test phone on the staging channel confirmed them.
* Don't publish during a live session unless it is a fix; apps apply it on the next start.
* Each update is built from the working tree: commit/push first so the code is the code you tested.
