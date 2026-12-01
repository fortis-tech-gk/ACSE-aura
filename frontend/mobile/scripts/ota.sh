#!/usr/bin/env bash
# Publish a JavaScript-only update (EAS Update / OTA) to the installed apps of one channel.
#
#   npm run ota:athletes:staging    -- "message"     # or: bash scripts/ota.sh athletes staging "message"
#   npm run ota:officials:production -- "message"
#   npm run ota:both:staging        -- "message"     # both apps
#
# The API address is baked into the JavaScript bundle, so staging and production updates are exported with their own
# EXPO_PUBLIC_API_URL (read from eas.json) - never publish production code to the staging channel or the reverse.
# Reaches only apps built with expo-updates on the same channel AND the same runtime version (= app `version`).
# A change to native code / dependencies / app.config.js native settings needs a new build and a `version` bump.
set -euo pipefail
cd "$(dirname "$0")/.."
APP="${1:?usage: ota.sh <athletes|officials|both> <staging|production> [message]}"
CHANNEL="${2:?usage: ota.sh <athletes|officials|both> <staging|production> [message]}"
MSG="${3:-OTA $(git log -1 --format=%h) $(date +%d-%b-%H:%M)}"
case "$CHANNEL" in
  staging)    URL=$(node -p "require('./eas.json').build.staging.env.EXPO_PUBLIC_API_URL"); EASENV=preview ;;
  production) URL=$(node -p "require('./eas.json').build.base.env.EXPO_PUBLIC_API_URL"); EASENV=production ;;
  *) echo "channel must be staging or production"; exit 1 ;;
esac
apps=("$APP"); [ "$APP" = both ] && apps=(athletes officials)
for a in "${apps[@]}"; do
  echo "==> $a -> channel $CHANNEL (API $URL)"
  APP_VARIANT="$a" UPDATE_CHANNEL="$CHANNEL" EXPO_PUBLIC_API_URL="$URL" EAS_NO_VCS=1 \
    npx eas-cli@latest update --branch "$CHANNEL" --environment "$EASENV" --message "$MSG" --platform android --non-interactive
done
