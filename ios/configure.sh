#!/bin/sh
set -eu
if [ "$CONFIGURATION" != Debug ]; then
  if [ "$APS_ENVIRONMENT" != production ] || printf '%s\n' "${SWIFT_ACTIVE_COMPILATION_CONDITIONS:-} ${OTHER_SWIFT_FLAGS:-}" | grep -Eq '(^|[[:space:]])(-D)?DEBUG([[:space:]]|$)'; then
    echo "error: Release requires production APNs and no DEBUG compilation condition."
    exit 1
  fi
fi

file="GoogleService-Info.plist"
scripts="$SRCROOT/../web"
if [ "$CONFIGURATION" != Debug ]; then
  scripts=$(mktemp -d)
  trap 'rm -rf "$scripts"' EXIT
  node "$SRCROOT/../shared/release-web.mjs" "$scripts" ios
fi
for script in config session-sync offline-work offline-register offline-workflows offline-data offline-reader; do
  /usr/bin/install -m 644 "$scripts/$script.js" "$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/$script.js"
done
output="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/$file"
if [ -f "$SRCROOT/$file" ]; then
  bundle=$(/usr/libexec/PlistBuddy -c "Print :BUNDLE_ID" "$SRCROOT/$file")
  if [ "$bundle" != "$PRODUCT_BUNDLE_IDENTIFIER" ]; then
    echo "error: Firebase iOS bundle identifier does not match the app target."
    exit 1
  fi
  /usr/bin/install -m 644 "$SRCROOT/$file" "$output"
elif [ -f "$output" ]; then
  echo "error: Firebase configuration removed. Clean Build Folder before rebuilding."
  exit 1
else
  echo "note: No iOS Firebase configuration; push disabled."
fi

if [ "$CONFIGURATION" != Debug ]; then
  /bin/sh "$SRCROOT/check-release.sh" "$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH" "$GG_WEB_ORIGIN" --resources-only
fi
