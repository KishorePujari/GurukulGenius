# Real-time inbox and mobile push

Phase 48: the first ready event triggers badge reconciliation instead of
an extra request at startup. A missing ready event falls back after 1.8s.
Visible clients back off summary polling from 20 to 120 seconds on stream
outages. Healthy streams reconcile missed updates after about three minutes.
Profile or ward changes discard page-local list baselines.

Apply migration 099 with `npx tsx scripts/migrate.ts` in api, restart the API and
run `npm run notifications:worker` separately for each database. Use a session
connection for LISTEN (not a transaction-pooling proxy). Both processes need
the same regional database. Keep reverse-proxy buffering disabled for
GET /v1/notifications/inbox/events; use HTTPS, allow Authorization and set the
proxy idle timeout above 15 seconds.

The active profile subscribes via a bearer-authenticated fetch stream. A
committed communication_inbox change signals that institution/profile only.
The app retrieves its summary through the normal gateway. Event frames contain
no messages, identifiers or credentials. Visibility changes, reconnect, a
watchdog and fallback sync recover missed signals. Delivery queue inserts wake
the worker; its timer handles scheduled sends, retry and listener outages.
The bell covers communication_inbox, not every row of the separate notifications
delivery table. Modules must publish through a supported notification path.

## Device setup

- Use a separate Firebase test project. Set FIREBASE_PUSH=true only in the
  intended sending processes and configure Application Default Credentials
  (for local testing GOOGLE_APPLICATION_CREDENTIALS points to a service account
  JSON outside this repo). This flag sends live mobile pushes even with other
  channels in mock mode. Do not use real family records for testing. Check
  pending jobs before switching on. Without the flag the existing HTTP/mock
  configuration remains in effect.
- Android: register com.evervictus.gurukulgenius and place the matching
  google-services.json in android/app. Rebuild with
  `./gradlew :app:assembleDebug -PAPI_ROOT=https://your-gateway`. The bundled
  web source is generated under build, not copied over src/main/assets/web.
  Grant notifications and sign in so the app can register its token.
- iOS: create a signed SwiftUI target (iOS 15+), add both Swift files,
  FirebaseCore and FirebaseMessaging, the matching GoogleService-Info.plist,
  and the Push Notifications capability. Configure APNs in Firebase.
  In the App struct use
  `@UIApplicationDelegateAdaptor(PushDelegate.self) var pushDelegate`
  and WebViewContainer as the root view. Set GGWebOrigin in Info.plist to
  the HTTPS origin serving both web and gateway. Native iOS is not a
  standalone build target in this repo yet.

## Verification

Run `npm test` and `node --import tsx scripts/check-notification-events.ts`
from api. The latter uses temporary tables and private event channels.
With two separate test sessions publish new homework to the parent's actual
school, campus, class and section. Check the open dashboard without reloading,
then repeat with the phone locked. Tap the push, verify the intended thread
clears, and verify another family's badge stays unchanged. Check permission
denial, network recovery, account switching and logout. Logout deregistration
is best effort for the current institution. Firebase acceptance means SENT,
not confirmed delivery. A partial multicast failure logs a count; only a
fully failed send enters the existing job retry path.

Default delivery is push with in-app fallback, without paid messaging fallback.
WhatsApp delivery and invitations are disabled, including legacy provider calls.
Existing historical records remain readable. Manual activation links are
available without a messaging provider; email and SMS invitations require
explicit configuration. No third-party messaging app is required on a phone.
