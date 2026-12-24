#!/bin/sh
set -eu
if [ "$CONFIGURATION" != Debug ]; then
  if [ "$APS_ENVIRONMENT" != production ] || printf '%s\n' "${SWIFT_ACTIVE_COMPILATION_CONDITIONS:-} ${OTHER_SWIFT_FLAGS:-}" | grep -Eq '(^|[[:space:]])(-D)?DEBUG([[:space:]]|$)'; then
    echo "error: Release requires production APNs and no DEBUG compilation condition."
    exit 1
  fi
fi

file="GoogleService-Info.plist"
source_plist="$SRCROOT/$file"
if [ "${GG_STAGING:-NO}" = YES ]; then
  source_plist="$SRCROOT/staging/$file"
  [ "$CONFIGURATION" = Release ] && [ "$PRODUCT_BUNDLE_IDENTIFIER" = com.evervictus.gurukulgenius.staging ] &&
    [ -f "$source_plist" ] && [ -n "${GG_STAGING_PROJECT:-}" ] && [ -n "${GG_PRODUCTION_PROJECT:-}" ] &&
    [ "$GG_STAGING_PROJECT" != "$GG_PRODUCTION_PROJECT" ] &&
    [ -n "${GG_PRODUCTION_ORIGIN:-}" ] && [ "$GG_WEB_ORIGIN" != "$GG_PRODUCTION_ORIGIN" ] &&
    [ "$(/usr/bin/plutil -extract PROJECT_ID raw -o - "$source_plist")" = "$GG_STAGING_PROJECT" ] ||
    { echo "error: Dedicated staging Firebase, gateway and bundle settings required."; exit 1; }
elif [ "$PRODUCT_BUNDLE_IDENTIFIER" = com.evervictus.gurukulgenius.staging ]; then
  echo "error: Apply Staging.xcconfig for staging builds."; exit 1
fi
scripts="$SRCROOT/../web"
if [ "$CONFIGURATION" = Debug ]; then
  node "$SRCROOT/../shared/release-web.mjs" "$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH" pdf
fi
if [ "$CONFIGURATION" != Debug ]; then
  scripts=$(mktemp -d)
  trap 'rm -rf "$scripts"' EXIT
  node "$SRCROOT/../shared/release-web.mjs" "$scripts" ios
  /usr/bin/install -m 644 "$scripts/offline-pdf.js" "$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/offline-pdf.js"
fi
for asset in config.js session-sync.js offline-work.js offline-register.js offline-workflows.js offline-data.js offline-reader.js shell.js attendance_common.js attendance_take.js attendance_parent.js homework_parent.js manage_homework.js notice_board.js timetable.js styles.css timetable.css; do
  /usr/bin/install -m 644 "$scripts/$asset" "$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/$asset"
done
output="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/$file"
if [ -f "$source_plist" ]; then
  bundle=$(/usr/libexec/PlistBuddy -c "Print :BUNDLE_ID" "$source_plist")
  if [ "$bundle" != "$PRODUCT_BUNDLE_IDENTIFIER" ]; then
    echo "error: Firebase iOS bundle identifier does not match the app target."
    exit 1
  fi
  /usr/bin/install -m 644 "$source_plist" "$output"
elif [ -f "$output" ]; then
  echo "error: Firebase configuration removed. Clean Build Folder before rebuilding."
  exit 1
else
  echo "note: No iOS Firebase configuration; push disabled."
fi

if [ "$CONFIGURATION" != Debug ]; then
  /bin/sh "$SRCROOT/check-release.sh" "$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH" "$GG_WEB_ORIGIN" --resources-only
fi
