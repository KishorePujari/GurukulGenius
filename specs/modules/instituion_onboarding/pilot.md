# Pilot school launch (Phase 44)

Before pilot approval, rehearse onboarding with synthetic records and the
[dedicated staging apps and release checklist](../../../docs/phase-98-staging.md).
Never transfer staging approvals or user sessions to production.

Platform Settings > Institution Readiness. Applies to **all new launches** on production runtimes,
including staging. Development retains the standard checklist. To preview blockers locally set
DEPLOY_ENV=staging and ROUTING_MODE=gateway on an isolated test instance; this is not a verified build.
Do not change a production runtime to development to remove a blocker.

## Before accepting

1. Select one school, a school lead, support contact, release owner and rollback window.
   Use separate databases, upload stores, credentials and monitoring per environment. Never clone
   demo data into production. Do not run seed scripts or raw demo SQL there. Use the migration
   runner (through 150 or later) before switching releases. It records historical demo-only
   migrations as skipped outside development. Install the updated infra/hooks/preflight on hosts.
   Review flagged fixtures manually; the detector checks known markers, not arbitrary synthetic records.
2. Run npm run typecheck, npm test and npm run test:release from api. For a UI smoke test with
   playwright-core and Chrome available run node scripts/check-pilot-ui.cjs. Deploy the same
   immutable build through staging first. Check the gateway and every assigned regional host.
   Configure the six distinct secrets in infra/runtime.env.example, MONITOR_ALERT_URL,
   Firebase application credentials plus FIREBASE_PUSH=true or live HTTPS push with API key.
   Use the same monitoring store within each deployment; worker MONITOR_REGION must match its
   routing code. Configure MONITOR_WORKERS for the jobs actually running. Test page delivery.
3. Onboard via the gateway, activate the administrator, confirm dates, active campus, class,
   subjects, feature scope, teacher and parent invitations and current student links. Validate
   the uploaded roster against the school's totals. The automated link test is a minimum sample,
   not proof of all families. Existing setup-only access remains in effect until launch.
4. Exercise workflows on a dedicated, already live staging test school with synthetic users,
   not a production parent account. Test a second school, school switching, rejected cross-school
   reads, teacher attendance and homework, background notification and read state, airplane mode
   and reconnect without duplicate writes, logout and offline data separation. Test payment
   reconciliation in sandbox or verify the module is disabled. Confirm restore and rollback.
   Attach redacted results to internal test tickets. Repeat a limited smoke test after launch.

## Mobile releases

For a paired local build, put the Firebase files at android/app/google-services.json
and ios/GoogleService-Info.plist (same Firebase project). Register the iPhone in the
Apple developer team; install signing identities and provisioning profiles for the app
and release-testing export in Xcode. Use a local credential manager to supply
PILOT_KEYSTORE (absolute path outside the checkout), PILOT_KEY_ALIAS, PILOT_STORE_PASSWORD
and PILOT_KEY_PASSWORD. Never put passwords in arguments, tickets or tracked files.
Also set PILOT_BUILD (positive unused build number, up to nine digits), PILOT_IOS_TEAM
and PILOT_ANDROID_CERT_SHA256 as described below.

```sh
npm --prefix api run pilot:check
npm --prefix api run pilot:build
```

Run from the repository root. Export PILOT_ORIGIN and the signing variables in the same
terminal first. The check does not build, sign or install anything. SDK tools are discovered
from PATH, ANDROID_HOME, ANDROID_SDK_ROOT, android/local.properties or the default Mac SDK.
PILOT_ORIGIN is the central HTTPS origin on port 443
without a trailing slash. Use an isolated pilot environment with synthetic users.
Only use the APK and IPA printed after successful verification under ~/GurukulPilot.
Unsigned rehearsal outputs are not pilot builds. No store upload or installation is automatic.
Use adb install -r with the verified APK on the selected test phone and Xcode Devices
and Simulators with the exported IPA on a provisioned iPhone. Do not uninstall an existing
app to resolve signing conflicts without first protecting any pending offline changes.

### Physical-device acceptance

Record OS version, build, environment, timestamps and outcome separately per platform.
Use a live push worker with Firebase credentials for the same project and APNs configured.
Do not include device tokens, names, credentials or private homework content in evidence.

1. Sign in as a linked test parent, grant notifications, background and lock the phone.
   Publish a uniquely labelled homework item from a separate teacher session. Confirm
   one generic system notification without opening the app, correct navigation on tap,
   and unread count clearing after reading. Repeat foreground and with another campus
   as a negative control. Confirm logout stops delivery for that account.
2. As a teacher load a class and homework form online. Disconnect Wi-Fi and cellular.
   Queue attendance and save a private homework draft. Check Sync Center, then background
   the app without force-stopping. Restore connectivity without reopening. Use a separate
   authorized session or server evidence to verify one attendance write and one draft
   backup, never a publication. Record timings. If no write is observed before reopening,
   record background delivery as unverified, not passed. OS scheduling is discretionary.
3. Reopen, check queue reconciliation, then repeat with a conflicting roster change.
   Confirm manual review rather than overwrite. After resolving pending work, switch
   schools and verify cached information stays isolated. Sign off only after both
   physical-device runs and resolution of blocking issues.

Use a Mac with codesign, plutil, Android SDK apksigner, apkanalyzer and aapt2 on PATH.
Use the actual central HTTPS origin without trailing slash. Build a signed non-debug APK with
-PAPI_ROOT=<origin> and -PWEB_BASE_URL=<origin>/index.html, matching google-services.json,
and an iOS distribution archive with GG_WEB_ORIGIN=<origin>, production APNs and bundled
GoogleService-Info.plist. Set PILOT_ANDROID_CERT_SHA256 (64 hex, no separators) and
PILOT_IOS_TEAM (10 characters) from approved signing records, not the candidate itself.

```sh
cd api
npm run pilot:mobile -- https://gateway.example release.apk School.xcarchive/Products/Applications/GurukulGenius.app
```

Missing tools, files, unrecognized compiled constants or mismatches block the check. Record the
output, build numbers and device results in the ticket. This is an operator-run artifact check,
not store submission or automatic verification of ticket contents. Independently verify Firebase
project, APNs delivery, privacy disclosures and actual signed-device behavior before sign-off.

## Launch decision and watch

Company onboarding viewers can inspect the checklist. Lifecycle managers sign off or revoke each
ticket (QA-123 format) on the selected onboarding school. GET/POST /v1/onboarding/schools/:id/readiness
uses Bearer authentication. POST ACCEPT takes version, release, item and reference (null revokes).
POST LAUNCH requires version and the displayed release. pilot_acceptance is scoped to institution,
environment, build and assigned server. Pending approvals expire after 14 days. Changes increment
launch_version and audit the actor and ticket. No student details in tickets. Staging approvals
never authorize production. Revoke approvals manually after material roster or scope changes.
Only choose Go live after all required checks pass and the school owner agrees.

Keep the live page visible (regional health refreshes every minute) and review Platform Health
at launch, +15 min, +1 h, +24 h and +72 h. Regional metrics cover all traffic, not individual school
outcomes. Existing monitor workers continue to send incident alerts without the page open.
Check actual teacher and parent sign-ins, delivery, queue age, error rates, p95, payments and
support tickets. Missing telemetry is unknown, not success. For privacy incidents or failed core
workflows suspend the school, notify the lead, preserve audit records, and follow the deployment
rollback procedure. Suspension revokes sessions; code rollback does not undo writes. Resume is
a separate operator decision for already launched schools, not a new launch. Never auto-resume.
