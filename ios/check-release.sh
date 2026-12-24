#!/bin/sh
# Used by Xcode after Copy Bundle Resources and by the pilot archive/export checks.
set -eu
app=${1:?Expected an app bundle}
origin=${2:?Expected the HTTPS gateway origin}
fail() { echo "error: $1" >&2; exit 1; }

case "$origin" in
  *[!a-z0-9.:/-]*|*.local|*.localhost|*.invalid|*.example|*.test)
    fail "Invalid production gateway." ;;
esac
printf '%s\n' "$origin" | grep -Eq '^https://([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$' ||
  fail "Set GG_WEB_ORIGIN to the public HTTPS gateway origin, without path or port."

[ -d "$app" ] && [ ! -L "$app" ] || fail "Missing iOS bundle."
node "$(dirname "$0")/../shared/release-web.mjs" "$app" verify-ios || fail "Unexpected offline code"
cd "$app"
find . ! -type d -exec /bin/sh -ec '
  for file do
    [ -f "$file" ] && [ ! -L "$file" ] || exit 1
    case "$file" in
      ./offline-pdf.js) ;;
      ./shell.js|./attendance_common.js|./attendance_take.js|./attendance_parent.js|./homework_parent.js|./manage_homework.js|./notice_board.js|./timetable.js|./styles.css|./timetable.css) ;;
      ./config.js|./session-sync.js|./offline-work.js|./offline-register.js|./offline-workflows.js|./offline-data.js|./offline-reader.js) ;;
      ./GurukulGenius|./Info.plist|./PkgInfo|./GoogleService-Info.plist|./Assets.car|./AppIcon*.png|\
      ./embedded.mobileprovision|./_CodeSignature/CodeResources|./Frameworks/libswift*.dylib|\
      ./Frameworks/SQLCipher.framework/SQLCipher|./Frameworks/SQLCipher.framework/Info.plist|\
      ./Frameworks/SQLCipher.framework/PrivacyInfo.xcprivacy|./Frameworks/SQLCipher.framework/_CodeSignature/CodeResources|\
      ./*.bundle/Info.plist|./*.bundle/PrivacyInfo.xcprivacy|./PrivacyInfo.xcprivacy) ;;
      *) echo "error: Unexpected iOS resource: $file" >&2; exit 1 ;;
    esac
    status=0
    LC_ALL=C grep -aiEq "GG_DEV_TEST_USERS|dev_test_users|dev_login|demo_login|access_debug|Admin@123|BEGIN .*PRIVATE KEY|http://localhost:8080" "$file" || status=$?
    if [ "$status" != 1 ]; then
      echo "error: Unsafe or unreadable iOS resource: $file" >&2
      exit 1
    fi
  done
' sh {} + || fail "Release resource check failed."

if [ "${3:-}" != "--resources-only" ]; then
  [ -f GurukulGenius ] || fail "Missing iOS executable."
  actual=$(/usr/bin/plutil -extract GGWebOrigin raw -o - Info.plist)
  [ "$actual" = "$origin" ] || fail "Incorrect bundled gateway."
fi
