# Gurukul Genius

Multi-tenant education platform for schools, colleges, universities and training institutes.
The web client and native mobile shells use a central authentication gateway. An account can
have several profiles; the active profile determines the institution, campus, role and access.

## Managed attachments (MVP-19 to MVP-23)

Run migrations through 226 and run `npm --prefix api run test:storage` with
the release suite's disposable PostgreSQL prerequisites. This test uses a
fixture scanner and signs URLs locally; it never connects to a cloud bucket.
See [storage operations](specs/implementation/file_storage_abstraction_plan.md)
for production settings and limits.

[Local setup](#local-setup) | [Database](#database) | [Architecture](#architecture) | [Mobile](#mobile) | [Testing](#testing) | [Operations](#operations) | [Troubleshooting](#troubleshooting)

## Functional review

Start with [MVP scope and screen audit](MVP_READINESS.md). Apply migrations
through 201. New schools automatically start with core features. Subscriptions
do not control feature availability. Existing schools keep their settings.
Use school capability settings for eligible add-ons. Update the bundled
apps for saved calendars, circular previews and queued student leave.

### Phase 107: mobile school workspaces

Apply migration 198 and deploy the gateway and school APIs before distributing
the new mobile builds. Open Dashboard online once per device/session. For
linked teacher, parent and student profiles, the shared mobile code requests
read-only summaries from `POST /v1/sync-telemetry/school` without switching
the server session. The gateway verifies the account link before routing.
The regional service derives the permitted campuses, sections and children.
Only changed rows are returned, along with the complete authorized order.

Offline, use the school selector or Saved school records on Dashboard.
Secondary views are text-only, expire within eight hours or at midnight India
time and cannot submit changes. Downloads are checked on dashboard entry
after 15 minutes. Active teacher registers and private drafts use the existing
queue. Sync pending work before switching the active profile online.
Revocations require connectivity to discover; local expiry still applies.
This does not enable offline payments, school administration or all roles.

From api, run `npm run test:release` in an isolated test environment,
`npm run test:ui` and `node scripts/check-offline-screens.mjs`. For device
acceptance, check school and child separation, airplane mode, access expiry,
reconnection and upload under the original profile on both platforms.

### Phase 106: mobile dashboard updates

Deploy the API and gateway before shipping the updated Android and iOS bundles.
No database migration or new service is required. On dashboard startup, reconnect
and foreground resume (after 60 seconds for a live view), the app refreshes
personalized dashboard configuration and content. No polling or terminated-app
execution is required. Only changed sections are transferred; the server still
authorizes and computes the current dashboard. Disabling rowSync sends full sections.

The native encrypted database keeps up to two verified versions for up to eight
hours, bounded by offline access. Offline editing and assignments are disabled.
This is a data-only update channel, not a mechanism to download HTML, CSS or JS.
See [dashboard contract](specs/modules/dashboards/role_layouts.md).

From api run `node --import tsx --test tests/dashboard-sync.test.ts tests/row-sync.test.ts`
and `npm run test:ui` (Chrome; simulated native storage). On devices, personalize,
restart offline, verify shortcuts, reconnect and check the new assignment.

### Phase 105: packaged mobile interface

Run `npm ci` in api before building either mobile app. Both use
`shared/release-web.mjs` and the production allowlist, including in debug.
JavaScript is minified with local identifier mangling, not property renaming;
CSS and HTML are compacted. No source maps or developer logins. Android
intercepts page loads; iOS supplies the page response locally and serves
subresources via ggasset. Neither loads executable updates from user storage.
The configured origin still controls sessions and the central gateway.

After upgrading, open the dashboard online once per profile. The encrypted
native database holds permissions, feature decisions and pins for up to eight
hours, bounded by the native access grant. A profile, campus, child, session
or read-epoch change invalidates reuse. Offline data is independently scoped
and expires separately. A visible link does not authorize a transaction.
Run `npm --prefix api run test:ui` and `node api/scripts/check-offline-screens.mjs`.
Validate signed packages before distribution; hashes inside packages are not
a substitute for platform signatures. Never put secrets into client code.

### Phase 103: offline recovery and device revocation

Apply migration 196 to the central database before deploying the API and
web client. Rebuild Android and iOS. Existing sessions need a fresh password
or supported OTP login to register the installation. In **Access Audit**,
select the institution and open **Mobile security & offline access**.
Company CEO, chairman/founder and super admin require institution management
or access-control management permission. Only the CEO can target other schools.
The list shows the last verified user, campus and platform, not a hardware ID.
Use the Access Control audit category with event prefix `MOBILE_` to review changes.

Revocation ends matching active sessions for that school and rejects the
registered installation on login, token rotation and school switch. Restore
requires signing in again. This is not remote erase or hardware attestation:
an offline device cannot receive the decision until reconnect, a reset or
reinstall may generate a new identity, and browser logins remain separate.
Suspend the account if credentials are at risk.

On session expiry the encrypted queues pause. Sign back into the same account
with the same school, campus, profile and role. The original deadlines remain:
seven days for private saves, eight hours for attendance, removals and workflow
batches. Sync Center shows conflicts for review. Explicit logout, account or
profile replacement and clearing storage are not recovery mechanisms.
Sync before switching. Test with `npm --prefix api run test:release` and
`npm --prefix api run test:ui`, then verify expiry and recovery on real phones.

### Phase 102: mobile offline access

Apply migration 195 before deploying the API, hosted assets and rebuilt Android
and iOS clients, in that order. Require the updated versions for enforcement.
The school policy is `institutions.offline_access_days` (1–7, default 7);
use the Phase 103 Access Audit controls to change it.
Login, OTP verification, profile selection and refresh supply the active
profile's policy and server timestamp. Only the native gateway response can
issue the saved authorization. Keep device clocks automatic (five minutes
maximum skew). A school policy change reaches devices on the next grant.

First login, account changes, expired or pre-102 sessions require connectivity.
Returning users unlock with the OS device credential or enrolled biometrics.
Only previously provisioned data is available, and record expiry may be
shorter than session authorization. The interface is bundled, but not all
data or transactions are available offline.
Disconnected devices cannot observe new revocations. Clock checks are not
tamper-proof on a compromised device or across reboot.

Before upgrading, sync outstanding work. Phase 102 clients only retain
private drafts at expiry. Phase 103 extends this to all four native queues.

Pilot device checks: verify biometric and PIN unlock, cancel, cold start
in airplane mode, expiry while open and while locked, account suspension
on reconnect, and same-owner draft recovery without cross-campus access.

### Phase 101

Phase 101: run `npm ci` in `api` (including dev dependencies for the bundled
PDF.js reader), apply migrations through 193 and rebuild both mobile clients. While online,
prepare a selection for marks, lessons, bus boarding, hostel attendance,
library or kit distribution. Disconnect and open the same menu entry.
Only saved selections are available. Reconnect and check Sync Center for
individual conflicts. Open Facilities > Work orders to prepare reports,
technician assignments and progress updates. Open Support Tickets and select
a ticket, open a physical verification round in Fixed Assets, and select a
campus in Governance before disconnecting. In Accreditation select a campus
and open a draft to prepare indicators and assessments. Verify PDF viewing and media
playback from saved notices and homework on each supported device.
See [offline limits and recovery](specs/architecture/offline_sync_strategy.md#phase-101-workflow-recovery).
Run `npm --prefix api run test:release` for the disposable database role and
capability matrix, gateway isolation and replay checks. Set `ENDPOINT_REPORT=1`
before that command for individual method/path results. Gateway checks use synthetic
profiles and check session and school selection, not handler permissions. Public,
callback and account-session contracts are listed separately. Parent and foreign-school
denials also run through the test API for Governance, Accreditation, Procurement,
Fixed Assets and Facilities, with foreign campus checks for campus actions.
The default summary lists missing role decisions by API module. With
`ENDPOINT_REPORT=1` the report prints one MATRIX row per protected method/path
and active role. Additional record fixtures check linked and unrelated students,
revoked family access, out-of-campus staff, notice ownership boundaries,
restricted circular audiences and poll options belonging to a different circular.
Notification fixtures cover all three mounted prefixes, including inbox visibility,
read state, revoked membership, campus reminder rules and queued SOS recipients.
They also exercise template and recipient-preference aliases, acknowledgements,
scheduled in-app messages and operator queue controls. The disposable database
has two campuses and a separate institution for account overrides, staff
workflow records, section assignments, attendance entries and register reports.
The matrix also exercises notification stream authorization and direct delivery,
family conversation membership, store distribution, LMS and planning selections,
and institution and campus settings. Homework fixtures check draft visibility,
attachment and read-log access, class changes and calendar/analytics totals.
The fixture suite also covers onboarding, routing, licenses, imports, invitations,
dashboard settings, device and sync endpoints, attendance policies, leave and
correction requests, hostel, visitors, facilities, support, Giving, transport
and alumni. Staff self-service checks include ambiguous phone matches, inactive
records and sibling campuses. Academic assignment denials use a local section
and subject without a matching teaching assignment or ward enrollment.
No external delivery provider or production school is needed for these checks.
Enrollment, fees and payroll include explicit permission and campus assertions;
an unexercised authorized write remains untested even if other roles were denied.
The eight public application/donation web assets are separate contracts, not
protected API routes. This removes 168 non-API pairs from the 21-role baseline.
These checks cover specific workflows, not every role and object combination.
Role 200/204/403 means the authenticated fixture matched an expected response;
an assignment denial does not prove that an assigned user can complete a write.
Two handlers deliberately use different denial responses. A private file 404
counts only for an existing attachment with a matching actor and tenant DENIED
audit event. Offline workflow 409 counts only for a rejected request ID with
reason `access` and no accepted items. Missing content, validation failures
and ordinary version conflicts are not authorization evidence. The release
suite prints unverified routes with their remaining roles.
Campus denial is a separate check. School=gateway is not a handler-level
ownership check. Untested means no fixture asserted that decision. For a
strict coverage gate run `REQUIRE_HANDLER_MATRIX=1 npm --prefix api run test:release`.
CI runs this strict gate. It fails if any protected pair lacks a decision.
See the [authorization matrix report](api/authorization-remaining.md) for
totals, provider test doubles, fixture dates and limits of ownership coverage.
Run `npm --prefix api run test:ui`
for offline form and attachment regressions.

Phase 100 adds [role-based offline downloads](specs/architecture/offline_sync_strategy.md).
Apply migration 189 and rebuild the native apps. Sign in online, select the
school and child where applicable, then check Sync Center > Refresh offline data.
Disconnect and check the saved dashboard, assigned student search for teachers,
and Parent Attendance. Change profile and confirm no previous records appear.
Run `npm --prefix api run test:release`, `npm --prefix api run test:ui` and
`node api/scripts/check-offline-screens.mjs` for database and browser regressions.

Run `npm --prefix api run audit:modules` for the [module inventory](docs/phase-99-review.md).
Route matches are discovery aids, not proof that the requirements pass.
Migration 188 adds versioned notice receipts. Rebuild both mobile clients for
offline Notice Board support. The active profile can search its latest 15 saved
notices within their visibility and academic-year limits. Reads and explicit acknowledgements queue for
revalidation; reconnect for attachments not saved locally. Payments still require a server.

## Staging and release management

See the [Phase 98 runbook](docs/phase-98-staging.md) for the dedicated database,
side-by-side mobile apps, Firebase configuration, release gates and rollback.
For an existing local staging database, run `npm --prefix api run staging:local:migrate`.
Never point staging at a production database or use real school records as fixtures.

## Local setup

Use Node.js 24 with npm, PostgreSQL 16 and a POSIX shell (macOS or Linux). Docker Compose
is optional if you already have PostgreSQL. Use Chrome for browser regressions. The commands
below assume the repository root unless they explicitly change directory. Dependencies and
the lockfile live in `api/`, not the root.

### 1. Install and configure

```sh
cd api
npm ci
# Only for a new checkout. Never replace an existing environment or encryption keys.
cp -n .env.example .env
```

Edit `api/.env`. Use these values **only for local development** with the supplied Compose database:

```dotenv
NODE_ENV=development
PORT=3000
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/gurukul_genius
ROUTING_MODE=gateway
CORS_ORIGIN=http://localhost:8080
NOTIF_PROVIDER_MODE=mock
FIREBASE_PUSH=false
```

Replace example or blank secrets. Generate a **different** value for each of
`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `STUDENT_PII_SECRET`, `HEALTH_RECORD_SECRET`,
`GOVERNANCE_DOCUMENT_SECRET` and `WEBHOOK_SIGNATURE_SECRET`. Run this once per value:

```sh
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Keep encryption keys stable and back them up separately. Changing a key without migrating
the data can make records unreadable. Do not commit secrets, device tokens or private files.
Check exported environment variables too: they take precedence over dotenv. See
[configuration](api/src/config.ts) and the [environment template](api/.env.example).

### 2. Start PostgreSQL and initialize the database

Still in `api/`, for a new local database:

```sh
docker compose up -d postgres
docker compose exec -T postgres pg_isready -U postgres -d gurukul_genius
```

Wait for "accepting connections". Compose uses a persistent volume and publishes port 5432.
Keep this development database off public networks. **Before starting the API**, follow
[Fresh database](#fresh-database) once or [Existing database](#existing-database) for an upgrade.

### 3. Start the application

Terminal A, from the repository root:

```sh
npm --prefix api run dev:all
```

Terminal B, from the repository root:

```sh
node ios/dev-server.cjs
```

Open [the login page](http://localhost:8080/index.html). Despite its name, the
[simulator server](ios/dev-server.cjs) also serves desktop browsers. It serves `web/` on
loopback and proxies `/v1/` and `/uploads/` to port 3000. The API's default port is **8080**,
so the explicit `PORT=3000` above matters. A standalone static server without this proxy
will send API calls to the wrong origin. Do not expose the development proxy publicly.

```sh
curl -fsS http://127.0.0.1:3000/v1/health
curl -fsS http://127.0.0.1:3000/v1/ready
curl -fsS http://localhost:8080/v1/ready
```

Health checks the process; readiness probes dependencies. The third request also checks
the proxy. Stop each terminal with Ctrl+C. Restart after API or environment changes;
`dev:all` does not watch source files. Reload the browser for web changes.

## Database

Run commands in this section from `api/`. Confirm the database host and name before
writing. The migration runner reads `DATABASE_URL`; the Compose commands below always
target the supplied local container. **They must point to the same database.**

### Fresh database

For an **empty, disposable local Compose database only**, follow the order used by
[release tests](api/scripts/release-test.mjs). The base role, permission and feature seeds
are separate from migrations. Stop at the first error.

```sh
(
  set -e
  node --import tsx scripts/migrate.ts 010_campus_profile_fields.sql
  for seed in 001_default_roles 002_default_permissions 003_feature_catalog 004_access_control_expansion
  do
    docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U postgres -d gurukul_genius < "sql/seeds/$seed.sql"
  done
  node --import tsx scripts/migrate.ts
)
```

For native PostgreSQL, create an empty database owned by your development role and use
`psql -X -v ON_ERROR_STOP=1 -d gurukul_genius` with the matching host and user instead
of the Docker invocation. The CI fixture uses test mode, not development demo data.

### Existing database

Back up shared data, review pending SQL and run one migrator at a time. Do not replay
the initial seeds, reset the school or delete migration history to fix an upgrade.

```sh
node --import tsx scripts/migrate.ts
```

[The runner](api/scripts/migrate.ts) sorts [SQL filenames](api/sql/migrations)
lexically, skips recorded IDs and commits each file and its history entry together.
The optional filename is an **inclusive upper bound**, not a rollback command.
On failure earlier files remain applied. Inspect the named migration and database
state, correct the cause and rerun. A clean rerun may print nothing. Check with:

```sql
SELECT id, applied_at FROM schema_migrations ORDER BY id DESC LIMIT 10;
```

Add new changes as a new zero-padded SQL file, not edits to a deployed migration.
Historical demo migrations 037, 041 and 052 are recorded without running their data
outside development or when `DEPLOY_ENV` is set. A recorded ID does not prove demo users exist.

### Optional demo data

Only on an isolated development database, before starting workers:

```sh
npm run seed:demo:refresh
```

This **resets** the fixture school (default `GURU`, Gurukul Genius Demo School).
Open [demo login](http://localhost:8080/demo_login.html) with `DEMO_MODE_ENABLED=true`.
Use `npm run seed:dev:reset` instead for the developer scenarios (default `GIS`).
For a **destructive** clean rebuild of both schools, back up the development
database, stop local workers and run `npm run seed:fixtures:reset` from `api`.
Only use a dedicated local GIS/GURU fixture database. This replaces institution
data, sessions, linked accounts and legacy seed accounts in one transaction.
Sign in again after restarting. GURU uses separate accounts; only GIS writes
`web/dev_test_users.js`. In Main Campus, Grade 1 A, test the teacher, the
single-ward parent and the baseline parent (same child), the student, and the
multi-ward parent (two other children). Today's register starts empty.
Review your diff; do not publish
generated logins, serve a raw checkout in production or use demo credentials for real users.

## Architecture

```text
Web / Android / iOS
  -> central gateway: authentication, active profile, tenant resolution
     -> LOCAL handling or approved regional API worker
        -> routes -> services -> repositories -> PostgreSQL and private storage
        -> queued jobs -> workers -> configured delivery providers
```

The [routing implementation](api/src/services/routing.ts) routes requests, not data.
Gateway and regional instances currently share database, application keys and uploads.
Clients always use the gateway, including after a school switch. Do not give clients
regional worker URLs. Use gateway mode even for single-machine development; no remote
targets are needed. See [tenant routing](docs/tenant-routing.md) before adding a region.

| Area | Start here |
| --- | --- |
| API | [Express entry point](api/src/server.ts), [route mounts and handlers](api/src/routes), [services](api/src/services), [repositories](api/src/repositories), [pool](api/src/db.ts) |
| Identity and permissions | [Tenant access](api/src/services/tenant-access-service.ts), [access rules](docs/ACCESS_RULES.md), [UI rules](docs/ACCESS_CONTROL_UI_RULES.md) |
| Web | [Login](web/index.html), [origin selection](web/config.js), [shell and navigation](web/shell.js), [role dashboard](web/role-dashboard.js), [themes](web/styles.css) |
| Sessions and offline work | [Session bridge](web/session-sync.js), [pending work](web/offline-work.js), [mobile Sync Center](web/sync_center.js) |
| Product requirements | [Module specifications](specs/modules), [repository instructions](AGENTS.md), [platform gap assessment](docs/platform-gap-assessment.md) |
| Delivery | [CI workflow](.github/workflows/api-ci.yml), [infrastructure](infra), [API notes](api/README.md) |

### Adding or changing a workflow

1. Read the relevant module specification. Document roles, screens, API contracts,
   data model, workflows and acceptance criteria before adding a module.
2. Use strict TypeScript and NodeNext imports with `.js` suffixes. Validate request
   input with Zod, keep route handlers thin, put business decisions in services and
   parameterized SQL in repositories. Use transactions for multi-table changes.
3. Send protected requests with `Authorization: Bearer <token>`, never a URL token.
   Resolve the active profile server-side. Verify institution, campus and record
   ownership or guardian links. Never trust a submitted role or institution ID alone.
4. Enforce software and institution feature flags, role permissions and user overrides
   on the API. Hide inaccessible actions and empty menus on the client. A dashboard
   assignment or visible button does not grant access. Audit sensitive changes.
5. Reuse shell controls, omit single-choice selectors and test Classic/Wow in both
   light and dark themes. Clear context-specific UI state on profile switches.
6. Add success, denial, cross-school and cross-campus tests. For background work,
   test duplicate delivery, retries, expired sessions and recovery after connectivity returns.

### Workers and notifications

Run npm scripts from `api/`. [dev:all](api/scripts/dev-all.mjs) starts the first four
processes below and stops the group if one exits. Do not start a second copy by accident.

| Script | Purpose |
| --- | --- |
| `npm run dev` | TypeScript API only |
| `npm run monitor:worker` | Monitor service and worker health |
| `npm run notifications:worker` | Process queued notification deliveries |
| `npm run fees:worker` | Process scheduled fee work |
| `npm run billing:worker` | Separate subscription billing loop, not included in dev:all |
| `npm run billing:run` | One billing pass; can change data |

Keep providers mocked locally. For a controlled push test, configure a matching Firebase
project, set `GOOGLE_APPLICATION_CREDENTIALS` to a protected **server-side** service account
file and explicitly set `FIREBASE_PUSH=true`. This can send real pushes even in mock mode.
Development `.env.firebase` only fills missing values, not an existing `false`.
Check the active recipient, event audience, feature access, preferences, queue, worker,
device registration and OS permissions separately. An inbox item is not proof of push delivery.
Never put sensitive student or staff identifiers in push payloads or logs.

[Notification eligibility](specs/modules/notifications/eligibility.md) uses the catalog
rules in [migration 184](api/sql/migrations/184_notification_eligibility.sql). Personal
settings separate required notices from optional choices. Delivery still depends on
event-specific recipients, active modules, channel availability and device permissions.

[Role dashboards](specs/modules/dashboards/role_layouts.md) and [Today's Work](specs/modules/dashboards/daily_work.md)
share the active profile. Check teacher timetable cover, parent ward switches and
campus-scoped approvals with `node --import tsx scripts/check-year-setup.ts` from
`api/` on a development database. Run `npm run test:ui` for browser checks. Verify
keyboard, screen reader, push and background behaviour separately on target devices.

## Mobile

### Offline data (Phase 88)

**Phase 89: preparing offline work.** Apply migration 185 by running
`npx tsx scripts/migrate.ts` from `api`. Update both mobile builds, the hosted UI and API. In the installed
app, open the authorized selection online and wait for "saved offline until".
Open Dashboard disconnected to work with the saved selection.

| Screen | Selection prepared online | Offline operation |
| --- | --- | --- |
| My Timetable | Selected week and filters | Read published periods |
| Marks Entry | One editable paper | Queue draft scores, absences or exemptions |
| Academic Planning | Section, subject and published units | Queue lesson plans |
| Transport | Passengers on an active trip | Board, mark absent, record drop-off |
| Hostel | Selected building today | Morning and evening roll calls |
| Manage Library | Issued/overdue page, or copy and borrower search | Return, eligible renewal or issue |
| School Store | Current page of pending allocations | Partial or complete handover |

One selection per operation. No full-school download. Queued work expires
eight hours after the first pending save. Open Sync Center online and verify
confirmation before changing profiles or signing out. Treat offline stock and
passenger actions as provisional. No live safety alerts while disconnected.
See the [workflow protocol](specs/architecture/offline_sync_strategy.md) for
retry, conflict and device testing requirements.

Open Dashboard online after sign-in. Sync Center shows saved copies and offers
**Refresh offline data**. Turn off connectivity and open Dashboard to read saved
homework and notices or take attendance. Changes are not confirmed until synced.
Android and iOS need updated native builds for hosted cold-start recovery.
Deploy the API and production web assets together; no schema migration is needed.

The [offline strategy](specs/architecture/offline_sync_strategy.md) describes
scope, limits, expiration and verification. The offline reader is not a mirror
of all pages. Test with a linked parent, a teacher and a second school account.
Verify locked-device startup, offline restart, access revocation on reconnect,
and pending upload retention on both devices before pilot release.

**Android:** use Android Studio, JDK 17, SDK 34 and the checked-in Gradle wrapper.
The app targets API 34, minimum API 24. The default emulator API root is
`http://10.0.2.2:3000`. From the repository root:

```sh
cd android
./gradlew :app:assembleDebug
adb devices
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

For a physical debug device use `./gradlew :app:assembleDebug -PAPI_ROOT=http://localhost:3000`
and `adb reverse tcp:3000 tcp:3000`. Recreate the tunnel after disconnects. Rebuild when
bundled web assets change. Use the same signing key for in-place updates; never uninstall
or clear app data while testing pending drafts. Put the Firebase Android client config
in `android/app/google-services.json` for package `com.evervictus.gurukulgenius`.
See [Android notes](android/README.md) and [Gradle settings](android/app/build.gradle.kts).

**Phase 97: transactional mobile changes.** From `api`, run
`npx tsx scripts/migrate.ts` (186), deploy API and notification workers,
then distribute updated web assets and native builds. Use the existing
`npm run notifications:worker` or `npm run dev:all`. Requires configured
Firebase Admin credentials and `FIREBASE_PUSH=true` for silent delivery.
Only upgraded apps register for these signals. Demo/fixture schools are
excluded. No separate public API, Firebase topics or new scheduler.

The 34 table triggers cover ten offline domains. Roster, notice, homework
and personal timetable changes request scoped revisions when eligible.
Marks, planning, transport, hostel, library and school store selections
are marked stale instead of overwriting work. Reopen the selection online
to prepare a fresh copy. Normal reconciliation remains necessary for missed
pushes, time-based changes and dependencies outside the trigger list.
The existing visible notifications remain separate from silent delivery.

Updated Android and iOS builds keep 40 recent recipient/workflow hints.
Eligible unlocked pages load missing encrypted readers on demand, so a notice
can refresh while taking attendance. Locked devices defer private reads
until unlock. Run `node scripts/check-offline-screens.mjs` from `api` to test
cross-school filtering, reader loading, transient failure and edit retention.

Run `node --import tsx --test tests/mobile-changes.test.ts` for payload
and scope checks. Set `TEST_CHANGE_DB=1` only on a migrated local fixture
database with a teacher and students for the rollback-only integration test.
It never contacts Firebase. See [offline sync](specs/architecture/offline_sync_strategy.md).

**Phase 96: Firebase refresh hints.** Deploy the API and notification workers,
then update shared web assets and rebuild Android and iOS. No schema change.
Existing eligible homework, timetable publication/cover and teacher attendance
reminder pushes carry an opaque invalidation hint. No additional push is sent.
Unlocked apps check the affected feed or roster by revision. Open family
homework and personal timetable views also refresh; edits are not reset.
Locked apps defer reads until unlock. Push delivery is best effort, not a
background execution guarantee. Registered clients use a 60-minute freshness
window for homework and timetable provisioning; other feeds keep their prior
checks. Older builds without Phase 97 rely on normal reconciliation or
manual refresh for ordinary notice publishing and roster edits.
Run `node --import tsx --test tests/firebase-push.test.ts` and
`node scripts/check-offline-screens.mjs` from `api` (Chrome required).

**Phase 95: local-first online startup.** On supported native builds an unlocked
session can show a read-only preview of saved class lists, homework, draft
context or lessons while the gateway checks access. There is no preview on a
cold start without a valid copy. A preview never authorizes writes. The live
register still checks policy, session and version; the editor does not replace
unsaved input. Expiry, scope changes and denials dismiss the preview.

Deploy regional API workers and gateway before distributing the shared web
assets and rebuilding the apps. No migration required. The optional
`X-GG-Rows: v2` header uses ordered revisions for personal timetable days,
family homework rows and teacher section lookups. Only eligible rows are
retained in the encrypted 30-minute baseline. Metadata, permissions and
other lookups remain live; initial loads, large lists and unsupported servers
can return full data. Disable via the existing rowSync compatibility switch.
Attendance uses the separate section manifest. To check online previews and
offline continuity run `node scripts/check-offline-screens.mjs` from `api`.

**Phase 94:** Android and iOS use the regular Take Attendance, My Homework,
Add Homework and My Timetable screens during connectivity failures. Deploy
the shared assets and rebuild both apps for full gateway outages. Sign in
online and allow the dashboard to provision the active profile first. For
teacher drafts, also open Manage Homework online after class lists or today's
periods are available. Only those class choices are retained. The offline
dashboard links to available screens; a missing or expired copy requires
reconnection. Existing registers, publishing, submissions and attachments
remain online-only. Private drafts are not published by synchronization.

Run `node scripts/check-offline-screens.mjs` from `api` with Chrome installed.
This checks production page controllers with a simulated native records bridge;
also test physical-device unlock, gateway loss, reconnect and server receipts.

**Phase 93:** Deploy the API first, then the shared assets and mobile builds.
On the mobile dashboard, active teachers automatically receive today's assigned
attendance lists and seven days of personal lessons and subjects. Parents and
students get the selected student's timetable and homework. Published notices
remain role-filtered. All downloads require the corresponding permissions.
An ambiguous campus or missing ward is not guessed. No new database migration.

MVP-04: deploy the current API before updating bundled clients. Dashboard entry,
unlock and reconnect check revisions automatically. No new migration is needed.
The active profile's encrypted directory, dashboard, editor and bounded academic
feeds use the current academic year end (India time, maximum 366 days). This
is not a full-year history download. Session, scope, publication expiry,
permission changes, storage budgets and offline authorization still apply.
Without a current year, feeds fall back to eight hours. Attachments, pending
transactions, secondary school summaries and live work counters have separate limits.

`POST /v1/attendance/offline-roster` with `directory:true` returns the
authorized section order, changed section directories and compact attendance
settings for today and up to seven upcoming days. A section revision excludes
daily leave and marks. The client joins today's settings to saved students,
not yesterday's attendance. Unknown assignments or missing day plans do not
grant marking rights. The server checks current ownership, policy, calendar,
roster, leave and conflicts on replay. Sync Center shows work, not downloaded
class lists. Revocations are learned on reconnect or enforced at access expiry.
Run `node scripts/check-offline-data.cjs` and `node scripts/check-offline-register.cjs`
from `api` with Chrome installed. These use simulated mobile sessions.

**Phase 92:** Deploy the shared web assets before updating Android and iOS.
Both apps use local SQLCipher databases for supported offline records, not
replicas of the school database. Use a device screen lock and sign in online
first. The native session binds storage to the gateway, institution, user
profile, campus and role. A missing campus is a distinct scope, not a wildcard.
Only matching, unexpired legacy records migrate on access. Browsers and older
apps retain their existing storage. No PostgreSQL migration is required.

Before pilot rollout, test offline reads and pending edits on physical devices,
switch campuses and accounts, then reconnect and verify the original user's
sync. Sync pending work before logout or account replacement. Never clear app
data to troubleshoot unsynced records.

**Phase 91:** Deploy the shared gateway assets first, then update both apps.
The [native transport contract](specs/architecture/native_bridge_contract.md)
describes session references, release checks and the legacy compatibility path.
From `api/` run `node --import tsx --test tests/mobile-{session,transport}.test.ts`
in Bash or Zsh. These tests simulate bridge replies; they do not exercise device networking.
No schema migration is required.

**Phase 90:** Run `npm --prefix api ci --include=dev` before building. Use one checkout
for gateway, Android and iOS. Deploy the packaged gateway first: its config.js supports both
legacy Android and the new prompt bridge. The shared release processor strips development
blocks and minifies first-party JS/CSS without source maps. iOS embeds only the offline
subset. Minification does not protect secrets. Keep R8 mappings private for crash diagnosis.
Set Node on the Xcode build PATH. Use the pilot build script to supply matching HTTPS origins.
Before upgrading a file-based Android debug installation, sync all pending work and verify
receipts. The new virtual localhost origin cannot read the old WebView storage. Reauthenticate
and provision downloads again. Do not upgrade with outstanding local work.

**Release check:** both debug and release builds require Node
on PATH and use the same [reviewed asset list](shared/release-web.txt) as the hosted web
package. Add production files explicitly and keep development-only sections inside paired
`DEV_ONLY` and `END_DEV_ONLY` comments. Never distribute a debug APK or an old build from Git.
From the root, inspect a freshly built APK against the same checkout with
`node api/scripts/check-android-assets.mjs android/app/build/outputs/apk/release/app-release-unsigned.apk`.
The pilot check also verifies the signed APK.

**iOS:** open `ios/GurukulGenius.xcodeproj` in Xcode, resolve Swift packages and run
the GurukulGenius scheme on iOS 15+. The simulator uses the gateway on localhost:8080
from local setup. Devices need signing and `GG_WEB_ORIGIN` set to the HTTPS gateway.
Release builds reject unexpected bundled resources. Use the packaged production
web UI on the gateway, never the raw web folder. For push, configure APNs in Firebase, enable Push Notifications and place
`GoogleService-Info.plist` in `ios/`. See [iOS setup](ios/README.md).

**Device smoke test:** send a non-sensitive test event to a linked test profile, verify
both inbox and locked-screen delivery, then verify read state. Save a unique offline
homework draft, check pending work, background the app, restore connectivity and check
the server for exactly one draft before reopening. Record OS version, power restrictions
and elapsed time. Background execution is OS-controlled, not guaranteed immediately.

For pilot prerequisites, set `PILOT_ORIGIN` to the HTTPS gateway and run
`npm --prefix api run pilot:check -- "$PILOT_ORIGIN"`. Resolve signing, build number,
Firebase and SDK checks before `pilot:build`. Keep signing materials outside Git.

## Testing

Phase 83 [dashboard daily focus](specs/modules/dashboards/daily_work.md) uses the
existing landing API and Asia/Kolkata school clock in all appearance modes.
Run `node scripts/check-dashboard-tabs.cjs` from `api/` for teacher countdown,
family, transport, approval and permission checks at mobile and desktop widths.
No schema migration is required.

From `api/`, run the checks relevant to the change. CI uses Node 24 and PostgreSQL 16.

```sh
npm run typecheck
npm test
npm run test:infra
npm run test:release
npm run backup:test
npm run test:ui
npm run test:pages
npm run build
```

- `test:release` creates a temporary PostgreSQL cluster. Run as a non-root user with
  `PG_BIN` pointing to the PostgreSQL 16 binaries, including `initdb` and `pg_ctl`.
  Docker alone does not install these tools on the host.
- `test:ui` uses Playwright Core and installed Google Chrome. Browser fixtures do not
  replace real-device push, background execution or payment sandbox tests.
- `build` compiles `src/` to `dist/`; `npm start` runs the compiled API only.
  `npm run lint` is currently a placeholder, not a quality gate.
- Use the [CI workflow](.github/workflows/api-ci.yml) for the full release sequence,
  including packaging, integrity checks and container smoke tests.

### Phase 81: screen review

From the repository root, with Google Chrome and the API dev dependencies installed:

```bash
cd api
npm run test:pages
```

The audit uses synthetic responses, so no running API, database or school login is
needed. It checks web entry pages at mobile and desktop widths in Classic and Wow,
each in Light and Dark. A nonzero exit means the audit failed or could not finish.
Inspect `api/page-review.json` for page errors, layout issues, accessibility violations
and checks requiring manual review. See the [screen-by-screen report](docs/phase-81-ui-review.md).

From `api/`, use `PAGES='^attendance' npm run test:pages` for a subset or
`REVIEW_SHOTS='^index\.' npm run test:pages` to also capture login screenshots.

### Phase 82: pilot launch checklist

Use the [operator runbook](api/docs/PILOT_RUNBOOK.md) for prerequisites, evidence
and recovery. On a configured deployment host, from the repository root:

```bash
GG_ROOT=/srv/gg/staging npm --prefix api run pilot:verify -- staging
```

This checks the site files and Compose configuration without deploying. After
deployment append the exact CI build ID to also check HTTPS, database readiness,
release identity and anonymous monitoring denial. For production, change both
the host directory and environment. Mobile signing has a separate check below.

Follow the [pilot launch guide](specs/modules/instituion_onboarding/pilot.md) and
record approval in **Platform Settings > Institution Readiness**. A clean page
audit alone does not authorize launch.

- Verify the HTTPS gateway, regional routing, migrations, production secrets, demo
  data separation, monitoring alerts, backup restoration and rollback in staging.
- Run `npm run pilot:check` from `api/` with pilot environment variables set.
  This checks prerequisites only. Build signed candidates with `npm run pilot:build`.
- Test real Android and iOS devices for push, offline sync without duplicates,
  accessibility, logout and school switching. Verify cross-school access is denied.
- Reconcile the school roster and parent links, confirm permissions and feature
  settings, and have school staff accept core workflows. Verify payments in
  sandbox or disable them. Assign launch support and rollback owners.

## Operations

| Task | Configuration and runbook |
| --- | --- |
| Security | [Hardening](docs/phase-38-security.md). Set `NODE_ENV=production`, disable `AUTH_DEBUG_HINTS` and `DEMO_MODE_ENABLED`, use one exact HTTPS CORS origin, distinct secrets and private uploads. |
| Routing | [Gateway setup](docs/tenant-routing.md). Configure `ROUTING_TARGETS`, shared routing secret and private worker ingress. Use `GG_EDGE=true` only behind the intended trusted proxy. |
| Monitoring | [Platform Health](specs/modules/dashboards/platform_health.md). Check `npm run monitor:health`, worker heartbeats, queue backlog, error rate and latency. |
| Capacity | [Performance](docs/phase-41-performance.md). Budget `DB_POOL_MAX` across all processes and listeners. Load-test only isolated environments. |
| Backups | [Recovery](docs/phase-39-recovery.md). Verify encrypted database and upload backups, key availability and an isolated restore drill before launch. |
| Deployments | [Infrastructure](docs/phase-43-infrastructure.md), [release and rollback](docs/phase-42-release.md). Promote the tested artifact through staging. An application rollback does not undo SQL. |
| Payments | [School fees](specs/modules/fees/online-payments.md) and [subscription billing](docs/invitations-and-licensing.md) are separate. Use test accounts and keep live billing disabled in development. |

## Troubleshooting

| Symptom | First checks |
| --- | --- |
| Port in use or proxy returns 502 | Verify API 3000 and proxy 8080. Inspect `lsof -nP -iTCP:3000 -sTCP:LISTEN` on macOS. Stop the owning development terminal with Ctrl+C. |
| All services stop | Find the first prefixed error before the shutdown messages. Check PostgreSQL, migration history and environment; restart the supervisor after correcting the cause. |
| Missing menu or dashboard | Verify active profile, school and campus, feature switches, permissions and dashboard assignment. Compare with a known permitted role, not just a company administrator. |
| Browser works but phone cannot log in | Verify the built gateway origin, network reachability, firewall, TLS and device clock. Do not point a device at the loopback-only simulator proxy. |
| Push missing | Check provider mode, matching Firebase project, device token registration, notification permission, worker logs and retry state. Never paste raw tokens into a ticket. |
| Migration fails | Record the filename and PostgreSQL error code, compare the expected schema with the selected database and check bootstrap order. Do not reset a populated database. |
