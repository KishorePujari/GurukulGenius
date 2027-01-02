# Offline Sync Strategy

## Mobile offline contract (agreed target, not implementation status)

- Ship the complete release-approved HTML, CSS, JS and assets in the signed
  Android and iOS apps. Use the same local screens online and offline. Never
  download executable updates through data sync. Bundled code grants no access.
- After online sign-in, provision each authorized regular-user context within
  its verified device and school policy. Use the normal switcher, dashboard,
  menus and forms even at cold start or when Wi-Fi works but the API does not.
  A reduced alternate workspace is not parity. First authentication, grant
  renewal, Platform Settings and payment execution require connectivity.
- Unlock only with valid device-bound authorization. Isolate encrypted records,
  files, cursors and pending work by account, institution, campus, profile/role
  and child where applicable. Clear previous screen state and ignore stale
  replies on switch. Neither a selected ID nor a network failure grants access.
  Enforce expiry locally and denials/revocation on contact. Academic-year
  roster retention must never extend authorization.
- After initial provisioning, read locally first. Sync scoped additions,
  changes, removals and changed media only. Advance a cursor only after durable
  application. Document exceptions such as invalid cursors requiring reseed.
  Security checks, receipts and writes are distinct from data refresh.
- Persist writes under the originating context before delivery. Automatically
  retry on recovery with stable IDs, server-side authorization and duplicate
  protection. Never replay as the currently visible role. Preserve unresolved
  work securely for owner review within policy.

Track delivery and exceptions in [MVP-29B](../../MVP_READINESS.md#mvp-29b-offline-school-campus-role-and-child-selection).
The saved context mechanism below is interim, not the acceptance standard.

## MVP-29B: Saved context selection

Keep the authenticated native owner and pending work unchanged while reading
an alternate school workspace. The target profile must belong to the account;
resolve campus, class and family scope at the API. Verify the installation in
the destination institution (migration 238). Cap workspace reads at the shorter
institution policy and active grant. A saved selection is only a pointer, not a
credential. Never authorize writes from it. Recheck child membership on refresh.
Full online activation continues through the authenticated profile selection API.

The bundled shell restores the encrypted selection before starting the original
profile's preview or loaders. Bind it to the navigation owner, projection scope,
campus and group. Render only routes backed by that group's authorized data.
Request `extended:true` on the school endpoint to include extra feeds for
verified installations. Match known revisions by group and campus; replace
order and discard removed rows. The native queue owner remains distinct from
the destination. This is not a second bearer session.

For secondary submissions keep the original institution and profile in the
native envelope. Persist each request ID before handoff, with destination
profile, institution, campus, role and child if applicable. Six extra native
slots share the existing scheduler but never replace unconfirmed work.
POST /v1/sync-telemetry/workflows routes only linked destinations, verifies
both installations and scopes tenant resolution to the single operation.
Allow new teacher registers, family or employee leave, support tickets,
assigned-section or selected-student homework publication, child submissions,
personal dashboard layouts, chat messages and reads, notice
receipts, circular reads, acknowledgements and eligible poll answers.
Check child membership again for every family submission. Restrict private
rooms by linked child without changing authorized class group membership.
Reuse domain authorization and receipts. No session selection or
new token is issued. The deadline is the earlier of eight hours and saved
workspace expiry. Review conflicting submissions under the original selection.

Verified clients request `extended:true, interactive:true` for the personalized
landing model, classes, chats and media. Match media by revision, not title or
URL. Namespace native chunks by school, profile, role, campus, group and feed;
store no file paths in the manifest. Never use the owner's inbox count in
another role's dashboard. Require live authorization for consent and payment.

Migration 243 extends transactional receipts for personal layouts. Recheck
the assignment revision at replay; never queue school-wide role reassignment.
An optional `history` selector on the school request uses campus, linked child,
room and an exclusive message cursor. Resolve the workspace and room on every
page. Cache pages only inside the originating selection and grant. Backfill is
best effort; older messages can be evicted under the native feed budget.
Keep outgoing attachment chunks outside evictable feeds. Bind each to the
owner, destination and request ID; assemble only for native handoff. Limit
chat and child submissions to 8 MiB each. Teacher publication allows eight
files up to 8 MiB combined. The native worker sends one bounded request, not
a resumable network stream. iOS stores large workspace jobs in backup-excluded,
authenticated encrypted files with a device-only Keychain reference and key.
Android uses its encrypted job store. Clean up after receipt,
explicit discard or expiry; missing chunks must never become text-only sends.

### Xiaomi synthetic retry check

From android, build with `./gradlew :app:assembleDebug -PGG_SYNC_LAB=true -PAPI_ROOT=http://localhost:39171`.
This replaces the debug APK output, not the installed school app. Verify the
application ID ends in .synclab before installing it. The lab has separate
storage, no Google services configuration and only generates synthetic data.
Rebuild normally without GG_SYNC_LAB before distributing the regular debug APK.

From api, run `node scripts/sync-lab.mjs` (loopback port 39172, five minutes).
Leave device port 39171 unforwarded. Open GG Sync Lab once. After it minimizes
and both slots report connection failure, run `adb reverse tcp:39171 tcp:39172`.
Expect one Parent receipt and Teacher 503 followed by confirmation of the same
request. Check GGSync logs for both receipt=ok; do not reopen the lab or
trigger a worker. Remove the test route with `adb reverse --remove tcp:39171`.
This covers native delivery only; use the isolated API release tests for
authorization and database idempotency. Do not route the school app to the lab.

## Phase 103: expiry recovery

Attendance, private saves and removals, and workflow batches use the same
owner-bound recovery handle. Strip upload credentials on expiry, retain
original deadlines and request IDs, and restore only the same gateway,
school, profile, campus and role. Do not resubmit terminal receipts.
Device revocation blocks new grants for this installation in one school;
it cannot erase offline content or invalidate a disconnected grant remotely.

## Phase 102: authorization lifetime

Enforce the active institution's 1–7 day policy in native storage. Derive
the deadline from server verification, not a client-provided expiry. Bind
to gateway, institution, profile, campus and role. Check device wall time
and elapsed time on unlock, during foreground use and on bridge access.
Network failure does not renew or revoke the grant. Explicit rejection
requires sign-in. A matching private draft handle is not an access grant.
Do not extend a record TTL or private draft retention on renewal.

## Phase 100: role-based downloads

Migration 189 indexes active student attendance and assigned transport routes.
The existing authenticated download endpoint accepts attendance, calendar and
workspace manifests. Each is an array of bounded IDs and revisions, never a
client query. The API rechecks the active profile, role, institution and campus.
Family data requires a currently linked selected student. Only workspace summaries
are eligible for company profiles and only for their active institution.

The complete order replaces previous membership. Only changed records include
content. A missing feed on a successful response removes the requested snapshot.
Permissions and disabled-feature changes rotate the read epoch. Pending work is
kept separate. Offline devices cannot learn of revocation until they reconnect.
Copies expire after eight hours at most, one hour for dashboard data.

Teacher search uses the same assigned section roster as attendance. Family
attendance includes name, class and up to 31 days of submitted or locked
period statuses. The calendar includes up to 40 published events in the next
90 days. Dashboard widgets are filtered using live role permissions and saved
layouts. Duty cards are snapshots, not authorization to admit visitors, release
children, approve payments, change payroll or perform clinical actions.
Company-wide data, clinical details, visitor identities, payment credentials,
and student contact details are not included in these projections.

## Phase 92: native database

Use a SQLCipher store per verified session owner (gateway, institution,
profile, campus and role). The profile ID is the per-user principal.
No raw SQL, filenames, keys or arbitrary partitions cross the bridge.
Version 1 stores resource, revision, expiry, feed flag and payload. Use
conditional revisions for concurrent edits. Only disposable downloads count
towards the feed budget. Pending uploads remain in their native worker slots.
An absent campus is a distinct profile scope, never a wildcard.
Require an unlocked, persistent native session. Old WebView rows may only
migrate under the matching scope, without extending expiry. Web browsers
and older mobile clients retain the original vault implementation.

## Phase 89: offline operations

The native app stores projections of the last authorized online view in the
encrypted feed budget. No additional directory fetch, location history, fees,
grade publication or outing approvals. Company profiles and demo sessions
are excluded. Family profiles can read their selected timetable but cannot
queue staff actions. Read copies expire after eight hours or eviction, and
are invalidated when the shell detects permission changes. Disconnected
devices cannot observe immediate revocations.

POST /v1/sync-telemetry/workflows accepts the existing mobile session token,
institutionId, profileId, role, batch requestId and up to 100 items with
individual requestId, campusId, recorded (device time in milliseconds) and
an allowlisted op. See api/src/services/offline-workflows.ts for strict schemas.
The gateway routes the request. Each item uses the existing domain service,
current authorization, feature flags, validation, audit and transaction.
Migration 185 claims an institution/campus/profile/request UUID and payload
digest atomically. Retries with identical content cannot repeat the mutation.
Receipts contain no raw form fields and are retained until operator cleanup.

200 confirms the batch. 409 with accepted/review IDs means partial success;
the foreground reconciler removes confirmed items and pauses rejected items.
Check the original module before retrying explicitly or discarding conflicts.
Unauthorized changes are never automatically forced through. Lost responses
and temporary outages may cause retries. The native slot is separate from
attendance, homework and communication. Offline timestamps are not proof of
physical presence. Server timestamps govern loan terms and stock accounting.
Use dispatch procedures for transport emergencies; delayed alerts are labelled.

Run npm run test:ui and npm test from api. On a migrated development database,
GG_TEST_RECEIPTS=1 node --import tsx --test tests/offline-workflows.test.ts
checks receipt contention and rollback with a synthetic row. Pilot gates:
exercise all workflows on physical Android and iOS devices, switch accounts,
revoke permissions, interrupt uploads, verify late notifications and confirm
domain effects and stock balances. Check conditional writes against competing
devices and use an isolated test school, never real passenger movements.

## Phase 88: mobile data engine

Installed, non-demo sessions only. Dashboard and Sync Center prefetch when
visible on entry, reconnect, resume and ward selection. Skip fresh data and
honor reported Save-Data/2G hints. Manual refresh bypasses freshness. There is
no polling or new always-running worker. Other roles and modules require
explicit adapters; arbitrary requests, payments and private files are not cached.

POST /v1/sync-telemetry/download with Bearer session, institutionId, profileId,
role, nullable campusId, optional ward and requested notices/homework arrays
of {id,revision}. API resolves fresh access and current membership; no company
scope or cross-school overrides. Each authorized feed returns {order,changed}.
Replace membership using order; retain unchanged cached rows by ID. Missing
requested feeds are removed. This reduces response bytes, not database reads
per refresh. Server computes revisions from bounded projections, no change log.

Homework: linked active ward, 20 published items due yesterday through the next
7 days, 15 minute freshness. Notices: 15 active published audience matches,
45 minute freshness, respect publication expiry. Text previews only (200 title,
4000 body characters); no attachments, contacts, credentials or HTML rendering.
Free text may itself contain private information. School changes, revocations
and message edits cannot be learned without connectivity.

Feed snapshots use the platform session vault (AES-GCM, non-exportable WebCrypto
key, scope and expiration bound as associated data). Limit 8 hours; prune
expired and oldest-expiring feed ciphertext above 2 MiB on refresh. Device
clock and WebView origin integrity are assumed. Local key storage does not
defend against a compromised OS or arbitrary code running on the trusted origin.
Invalidate readable snapshots on observed relevant permission changes and
mandatory update. Never evict pending writes to meet the feed budget.

Hosted startup fallback loads only packaged reader scripts on connectivity
errors, without remote scripts or API caching. Reconnect to refresh or review.
From api run npm run test:ui and node --import tsx --test tests/offline-data.test.ts.
Browser bridge simulations do not replace real device lock, airplane-mode
restart, OS storage pressure, clock change and foreground recovery tests.

Teacher class lists use the encrypted session vault, scoped by gateway, session,
institution, profile, role and campus. Refresh on eligible mobile dashboard or
attendance entry after one hour, or manually. Expire at 8 hours or midnight IST,
whichever comes first. Only basic new attendance registers can be queued from
these lists. The native attendance slot contains a batch with stable per-register
IDs and expires eight hours from its first save, independent of list expiry.
No student labels are sent in the batch. Recheck access, policy, roster, period
and register version online. Revocations cannot be detected while disconnected.
Browser regression: from api run node scripts/check-offline-register.cjs.

## Phase 68: mobile recovery
Migration 174 adds an institution-scoped recovery outbox. The regional
notifications worker checks recent resolved API heartbeat/database outages
from monitoring. Only active mobile registrations declaring syncRecovery=1
via the authenticated device-token API qualify. Deduplicate across workers,
exclude demo/suspended tenants, recheck ownership before dispatch, rate-limit
per registration, retry transient failures and expire stale signals.
Send normal-priority data-only Firebase messages with a single versioned
constant. No URLs, tenant keys, credentials, student data or draft IDs.
Signals are hints, not authorization. Each device checks local pending work,
coalesces repeated hints and uses the existing authenticated upload path.
Keep scheduled recovery if push is disabled, throttled or lost. Android
reports standby limits and maker guidance in Device Health. Do not alter
phone settings. Verify isolation, cooldown, boot recovery and duplicate
signals. Test an interrupted device tunnel separately from a regional outage.

## Phase 48: online bandwidth

Authenticated GET list refreshes may send X-GG-Rows: v1 followed by
ordered, comma-separated 128-bit row fingerprints. The gateway never
serves private data from cache. After normal authorization and filtering,
the API can replace unchanged rows with zero-based references to that
request's baseline. The full ordered result determines removals and page
boundaries. Never reuse failed responses, writes, credentials or sensitive
detail endpoints. JS baselines are page-memory only, bounded and scoped to
the session, profile, school, campus, ward and exact filters. Old clients
and servers continue to exchange regular JSON. No schema changes.

Parent attendance requests up to twelve trend months with ward-summary
using the optional series query; only the selected month gets peer analysis.

Validate from api with node --import tsx scripts/check-bandwidth.cjs (Chrome
and playwright-core), node --import tsx scripts/check-ward-trends.ts
(temporary PostgreSQL tables), and the routing and row-sync tests. Measure
compressed transfer and process CPU separately before sizing deployment:
list deltas reduce transfer, not the authorization or list query itself.

## Current implementation (migration 100)

Load the class online before marking attendance. One pending register per tab
can retry on reconnect or when Take Attendance reopens. A stale version,
locked session, changed roster or period requires review, not automatic merge.
The most recent student directory page is searchable for 30 minutes without
contact details, photos, or government IDs.

New homework and communication forms support one private draft per profile,
institution, campus (including institution-wide), role and kind. Files are not included. Reconnecting
on the relevant screen backs up the draft, never publishes or dispatches it.
POST /v1/sync-telemetry/draft rechecks profile and permissions. Revision
conflicts preserve the local copy. Server storage requires pgcrypto and a
stable STUDENT_PII_SECRET of at least 32 characters. Do not rotate this key
without migrating existing encrypted data.

Switched staff profiles use the same form and the verified workspace outbox.
The workspace context carries only authorized draft revisions. A privateDraft
save or clear uses the original installation owner plus the destination
profile, role and campus. Never submit a draft as a publication or chat.
Apply the encrypted mutation and its idempotency receipt in one transaction.
Only coalesce edits not yet dispatched; serialize later edits behind the
in-flight revision. The workspace replay deadline is eight hours or earlier
grant expiry. A private local save may remain for up to seven days within
the grant. MVP-32B assigns up to 100 independent workspace entries to matching
native slots after durable commit. Preserve the original slot names, request
IDs and Android scheduler lanes on upgrade. Android limits workspace sends
to two concurrently; iOS drains serially. A receipt-dependent draft edit
or interrupted handoff still requires shared reconciliation. Never claim
delivery until the server confirms it, or extend a grant during recovery.

Local writes require WebCrypto and IndexedDB outside demo mode. Browsers
keep the key in the current tab. Android and iOS WebViews instead retain
a non-exportable AES-GCM CryptoKey in IndexedDB for the same authenticated
session, API origin, school, profile, campus and ward. This is WebView
storage, not a hardware keystore. Device storage eviction can erase it.

After an app restart, reconnect, choose Resume session and reopen the
relevant screen. The normal gateway bootstrap verifies the session.
Take Attendance retries its pending register. Open Add Homework or
Compose Communication to sync and restore private drafts. Newly saved pending mobile
homework and communication drafts expire seven days after the original save.
Retries do not extend that deadline. Browser work, attendance, draft removals
and synced local copies retain the eight-hour limit. Student and calendar
snapshots expire after 30 minutes. Expiry
is checked on read and stale records are pruned during writes.
Explicit logout, profile changes and access revocation invalidate local work.
Session expiry pauses pending private drafts. Only a matching sign-in on
the same secured device, gateway, school, campus, role and profile can
resume the draft handle. Normal session and attendance keys do not resume.
Within 24 hours of expiry Sync Center shows a warning and the native
app requests a local reminder. Delivery depends on device settings.
No draft text or personal identifiers are included. Sync or discard
cancels the reminder. Never log out before syncing pending work.

Installed shells mirror current-school queued requests into encrypted
native storage (Android EncryptedSharedPreferences or iOS device-only
Keychain). Only attendance upserts and private draft saves/clears are
eligible. There is one slot per kind. Data includes the current session
token, not a refresh token. The configured gateway must match the app
origin for uploads. The APIs resolve tenant access again on each retry.
Android may renew a failed upload once through the central refresh endpoint
using the matching persisted session on a secured device. Refresh credentials
stay in the encrypted session vault, never in the work item. Rotation updates
the session and matching pending items together. A failed authentication
pauses the encrypted work for session recovery, without extending its lifetime.
An actual permission denial is not a reason to refresh.
Android watches the default network while the app process is alive, including
when the activity is minimized. Each newly validated network triggers a best-effort
upload of pending slots. Repeated validation events are ignored. Native attempts
serialize per slot and re-read the encrypted payload before submitting it.
Android requests expedited, connected WorkManager work per slot. Only slot,
retry stage and scheduling lane numbers enter WorkManager. Quota exhaustion
permits ordinary scheduling. A transient failure persists an ordinary connected
successor on alternating unique lanes before returning success. Retry targets
are 1, 3, 5 and then 15 minutes, doubled when not charging at 20% or below.
From the third delay, add up to 60 seconds of jitter. If scheduling fails,
request WorkManager linear backoff. Boot and in-place updates
recheck the encrypted slots. Legacy JobScheduler jobs are retired after
WorkManager confirms enqueue, and remain a fallback on enqueue failure.
An explicit visible save may start a dataSync foreground service with a
generic notification. It stops once uploads settle, after sustained loss
of connectivity, on user dismissal via the notification action, or after
five minutes from the most recent visible save. Stopping the service does
not remove work. WorkManager retains the connected retry with backoff.
On Android 10+ a network unblocking callback can resume pending uploads
even if Wi-Fi never changes. App unlock retries pending slots on all supported
versions. Doze, quota and manufacturer limits can delay background work;
no exemption, permanent service or exact alarm is required.
Neither recovery nor background retries start this service directly.
No scheduling path replaces the original revision or extends its expiry.
While Android can run the app, a save or reconnect also arms a short burst per
slot with delays of 10, 20, 40 and 80 seconds. Stop the timer when disconnected
or after four attempts. Background workers do not restart the burst.
This covers a gateway returning without another connectivity change. No
continuous reachability probe is needed. Retries keep the original revision
and expiry. A successful HTTP response must include JSON ok=true. An explicit
conflict or access/validation rejection pauses uploads for review, leaving
the encrypted WebView copy available until its original expiry. On Android
dashboard bootstrap a missing native draft can be restored from that copy
within the same authenticated scope, without replacing another native job.
iOS BGProcessing is registered in the shared Xcode target (ios/README.md).
The OS decides background execution time; force-stop, expired
sessions or device restrictions can prevent delivery. Transient errors
reschedule. Terminal results replace the native payload with a receipt.
Sync Center and the originating screens reconcile receipts on next use.
Expiry is enforced before upload, not an exact-time disk deletion.
Logout cancels queued work, not writes already accepted by the server.

Device verification: load a class online, disable connectivity, save a
register and private draft, then background the app without force-stop.
Restore connectivity and verify server audit entries before reopening.
Use a hosted gateway or USB adb reverse for this test. Wireless adb reverse
can disappear when Wi-Fi is turned off, and restoring the tunnel later is not
itself a network change on the phone.

Android debug diagnostics: use `adb logcat -s GGSync:I`. Expect a private-save
event, encrypted slot commit, timer and persisted job registration, followed by
an upload attempt and a receipt or a retry. No payloads, identifiers, exception
messages or tokens should be logged. The timer is armed at enqueue, not just
after the first scheduled job. Background execution remains subject to Android.
Run OfflineRecoveryTest on a disposable emulator only, with Gradle property
`-PAPI_ROOT=http://localhost:18371`. It tests one synthetic revision against a
delayed loopback listener without starting the UI. Restore the normal API root
when building the physical-device APK.
Check that Sync Center reconciles once, that the draft is not published,
and that a competing register edit produces a conflict. Repeat with
logout before reconnecting and verify no upload.

Regression check: with Chrome and playwright-core available, run
`node api/scripts/check-mobile-storage.cjs` from the project root.
This simulates both shell markers across process restarts; also test
force-close and recovery on actual devices before shipping.

This document defines the offline and sync architecture for Gurukul Genius.

It applies to:
- Web runtime
- Android shell
- iOS shell
- Windows shell
- macOS shell

The goal is to support selective offline capability in a safe, scalable, and user-friendly way.

This is not a full offline-first platform for every feature.
It is a controlled offline strategy for the workflows that benefit most from resilience in low-connectivity conditions.

---

# 1. Purpose

The offline strategy should provide:

- graceful behavior during poor connectivity
- cached access to selected recent data
- local capture of selected actions
- safe retry after reconnect
- clear sync status to users
- minimal data loss risk
- predictable conflict handling

---

# 2. Offline Philosophy

Gurukul Genius should support **selective offline operations**, not unrestricted offline access.

This means:

## Supported Offline
- read recent cached data where safe
- queue selected user actions
- sync later when network returns

## Not Fully Supported Offline
- live payment
- real-time transport tracking
- high-risk approvals
- broad admin configuration
- analytics that depend on fresh server state
- unrestricted cross-module edits

The product should not pretend everything works offline.

---

# 3. Offline Capability Tiers

## Tier 1: Cached Read-Only
User can see recently cached information.

Examples:
- recent dashboard snapshot
- student basic details
- class list
- attendance list for selected class
- issued library items summary
- parent child summary

## Tier 2: Offline Capture with Later Sync
User can perform an action locally.
Action is stored in a sync queue and submitted later.

Examples:
- attendance marking
- visitor pickup note capture
- expense draft entry
- store distribution draft
- basic note/comment entry

## Tier 3: Online Required
Action requires active connection.

Examples:
- fee payment processing
- result publication
- payroll finalization
- role/permission updates
- deep settings changes
- transport live map

---

# 4. Recommended First Offline Candidates

These should be prioritized for MVP or early post-MVP:

## 4.1 Attendance
Strong candidate because:
- teachers may face poor connectivity
- daily use is high-frequency
- delayed sync is acceptable if tracked clearly

Offline support:
- preload student list
- allow mark attendance locally
- queue submission
- sync later

## 4.2 Student Basic Lookup
Support cached read-only access to:
- student list
- student profile basics
- parent contact basics
- class rosters

## 4.3 Notifications Snapshot
Allow viewing recent notifications already cached.
Do not assume fresh delivery while offline.

## 4.4 Visitor / Pickup Assist (Selective)
Allow local capture of checkpoint state only if sync policy is safe.
Use carefully due to security sensitivity.

## 4.5 Store / Distribution Assist
Allow local marking draft for distribution if later sync is acceptable and conflicts are manageable.

## 4.6 Library Issue/Return Assist (Optional)
Support only after queueing and conflict handling are well tested.

---

# 5. Data Storage Layers

The client runtime may use:

- Service Worker for asset caching
- IndexedDB or equivalent structured local storage for queued actions and cached records
- secure local storage for limited sensitive runtime metadata if needed

Rules:
- do not use ad hoc scattered local storage for business records
- use a structured local data model
- keep cached data scoped by tenant and user profile where required

---

# 6. Cache Categories

## 6.1 Static Asset Cache
Includes:
- HTML shell
- JS bundles
- CSS
- icons
- lightweight assets

Purpose:
Allow app launch and UI rendering even in weak connectivity.

## 6.2 Reference Data Cache
Includes:
- code sets needed for active workflows
- class list
- section list
- subject list
- student roster for selected teacher/classes
- selected product/item catalogs where relevant

Purpose:
Support forms and list rendering without network.

## 6.3 Recent Operational Data Cache
Includes:
- recent attendance sessions
- recent student profiles opened
- recent notifications
- recent dashboard summary

Purpose:
Support practical offline access to last-used data.

## 6.4 Sync Queue
Stores user actions waiting to sync.

Examples:
- attendance save request
- expense draft save
- comment add
- local distribution mark

---

# 7. Sync Queue Model

Every queued action should capture:

- queue_item_id
- tenant_id
- user_id
- module_name
- action_type
- payload
- created_at
- local_status
- retry_count
- last_attempt_at
- conflict_state
- related_entity_keys

Suggested statuses:
- QUEUED
- SYNCING
- SYNCED
- FAILED_RETRYABLE
- FAILED_CONFLICT
- CANCELLED

---

# 8. Queueable Action Rules

An action is queueable only if:

- it can be replayed safely
- it does not require immediate external side effects
- conflict can be resolved or surfaced
- the user understands it is pending sync

Examples of good queueable actions:
- attendance mark submission
- note/comment draft
- local checklist completion
- local store distribution draft

Examples of poor queueable actions:
- fee payment settlement
- payroll publish
- result publish
- permission change
- critical compliance approval

---

# 9. UI Sync States

The user must always understand sync status.

Recommended states:

## Online
All actions sync normally.

## Offline
No connection.
Queued actions will sync later.

## Sync Pending
There are unsynced local actions.

## Syncing
Queued actions are being uploaded.

## Sync Failed
Some actions require retry or review.

## Conflict Detected
At least one queued action conflicts with server state.

---

# 10. User Feedback Rules

When offline:
- show unobtrusive but visible offline banner
- label queued actions clearly
- avoid fake “saved successfully” unless explicitly “saved offline”

Recommended messages:
- Offline mode: your changes will sync when connection returns.
- Attendance saved locally and waiting to sync.
- 2 actions pending sync.
- Some items could not sync and need review.

Avoid misleading messages like:
- Saved successfully
when server persistence did not occur.

---

# 11. Sync Triggers

Recommended sync triggers:

## Automatic
- network reconnect
- app resume / foreground
- periodic retry timer
- manual refresh action

## Manual
- user taps “Sync Now”
- user opens pending sync center

---

# 12. Sync Ordering Rules

Queue items should sync in controlled order.

Suggested rules:
- preserve order within same module/entity when needed
- prioritize critical educational workflows first
- prevent duplicate submission of same logical action
- deduplicate safely if queue contains equivalent retries

Examples:
- attendance session create before attendance finalize
- note create before note update

---

# 13. Conflict Handling Strategy

Conflicts will happen when:
- server state changed while client was offline
- another user updated same record
- action is no longer valid
- target entity no longer exists

## Conflict Types
- VERSION_CONFLICT
- ENTITY_NOT_FOUND
- POLICY_BLOCKED
- DUPLICATE_ACTION
- PERMISSION_CHANGED

## Conflict Resolution Modes

### Automatic Resolution
Use when action is harmless or mergeable.

### Manual Review
Use when user input is needed.

### Server Wins
Use for sensitive states where stale client action must not override server truth.

### Client Retry After Refresh
Use when local state can be refreshed and replayed.

---

# 14. Attendance Conflict Strategy

Attendance is a key offline workflow and needs explicit handling.

## Safe Model
Queue submission against:
- class
- date
- attendance mode
- teacher
- local version / session reference if available

## Conflict Examples
- attendance already finalized by another user
- correction window closed
- class mapping changed
- student list changed

## Recommended Behavior
- if session still open and not changed materially -> apply
- if finalized or locked -> raise conflict and require admin/teacher review
- show user which session failed and why

---

# 15. Draft vs Final Model

For some workflows, offline should save only a draft locally, not a final authoritative action.

Examples:
- long forms
- expense entry
- note-taking
- store distribution draft

This can reduce conflict risk.

Recommended pattern:
- local draft
- server finalization when online

---

# 16. Data Freshness Rules

Cached data must be labeled or inferable as not necessarily fresh.

Examples:
- Last updated 8 minutes ago
- Offline snapshot
- Last synced at 10:32 AM

Do not present stale data as live, especially for:
- transport
- finance balances
- compliance severity
- live notifications

---

# 17. Tenant and Role Isolation

Offline data must remain scoped.

Rules:
- cache and queue entries must be namespaced by tenant
- role/profile switches must isolate offline data correctly
- logout must clear or protect scoped offline data appropriately
- cross-tenant leakage through cache is unacceptable

---

# 18. Security Rules

Because local data exists offline:

- avoid storing highly sensitive fields unless truly required
- mask or omit sensitive PII where possible
- use secure storage for sensitive tokens/keys
- clear queued data on logout if policy requires
- respect demo mode restrictions separately from offline logic

Examples of data to minimize locally:
- full government IDs
- salary details
- tax proofs
- sensitive medical data

---

# 19. Demo Mode Interaction

Demo mode and offline mode must coexist safely.

Rules:
- demo mode may still cache assets and recent demo data
- demo write blocking remains in force even if offline
- do not queue real demo writes for later sync
- demo interactions may be local-session only

---

# 20. Sync Center UI

The installed Android and iOS apps expose sync_center.html in the root
sidebar for verified non-demo profiles
with access to at least one supported workflow. The center reads encrypted
records for the active profile and institution, not a school-wide report.
An online bootstrap is required on first entry. The loaded screen can
show offline state without polling. Retry and Retry all reuse the original
attendance request or private draft revision. They never publish or send.
Conflicts stay blocked until reviewed in the original screen. Discarding
a conflicted draft removes the local copy only. Last sync times reflect
local confirmations, not a live comparison with the server. Calendar and
student copies refresh from the original screens only.

Browsers, including phone browsers, redirect direct Sync Center links to
the dashboard. Unsynced drafts and attendance trigger a contextual notice
and a browser beforeunload warning only while there is pending work.
Encrypted tab-scoped records can retry on reconnect. Conflicts require
review on the original page. Closing the tab loses access to the local
copy; browser-controlled exit prompts are not guaranteed on every device.

Run `node api/scripts/check-sync-center.cjs` with Chrome and playwright-core
to test the responsive layout, permission changes, replay and conflicts.

Screen requirements:
- pending actions list
- failed sync items
- conflicts
- retry button
- details drawer

Suggested fields:
- module
- action type
- created at
- current sync status
- error/conflict summary
- retry action

This is especially useful for:
- teachers
- field staff
- store operators
- security flows

---

# 21. Recommended MVP Offline Scope

For MVP, support only:

- asset caching
- recent dashboard snapshot
- teacher attendance capture queue
- recent student/class reference data
- offline banner and sync status

Defer until later:
- complex offline edits
- finance posting
- result publication
- multi-entity admin workflows

This keeps risk manageable.

---

# 22. Suggested Architecture Components

## Client Runtime
- cache manager
- offline detector
- sync queue manager
- conflict resolver
- sync status presenter

## Backend
- idempotent APIs where needed
- action replay safety
- version/conflict response codes
- sync-friendly endpoints for queue replay

---

# 23. API Response Expectations for Sync

Server responses should help sync logic.

Useful response codes:
- OK
- DUPLICATE_ACCEPTED
- CONFLICT
- LOCKED
- PERMISSION_DENIED
- INVALID_STATE
- RETRY_LATER

These should be translated into user-friendly sync outcomes.

---

# 24. Metrics to Track

The system should track:

- queued actions count
- sync success rate
- sync failure rate
- conflict frequency
- offline session count
- average time to sync after reconnect

This helps improve product reliability.

---

# 25. Non-Negotiable Rules

- offline support must be selective and explicit
- users must know when actions are queued vs synced
- sensitive workflows should stay online-only unless strongly justified
- queued actions must be scoped by tenant and user
- conflict handling must be visible and safe
- MVP should keep offline scope narrow and high-value

## Phase 93: automatic provisioning

On mobile start, resume and reconnect, refresh permitted feeds and today's
assigned class registers. The server derives scope, current year, active
assignments and linked ward. No company-wide replication. A single active or
unambiguous campus is required for automatic academic copies. Never guess a ward.
POST /sync-telemetry/download accepts timetable revisions by date and a subjects
revision. POST /attendance/offline-roster accepts section revisions. Complete
ordered manifests replace membership, including removals. Apply changes only to
the original native session, profile, campus, ward and read generation. A denial
clears read copies, not queued edits. Existing encrypted records, expiry limits,
offline reader and Sync Center are reused; no schema migration.

## Phase 94: native screen continuity

Only known connectivity failures may open the bundled Attendance, My Homework,
Add Homework or Timetable screen. Reuse the same page controllers and styles,
not cached HTML from a network response. An unlocked persistent session and a
live, scoped encrypted copy are required. No permission reconstruction. Recheck
identity, read generation and expiry on resume and before queueing work. Only
new attendance registers and private homework drafts can be queued; conflict
and permission checks remain server authoritative. No new endpoint or schema.

## Phase 95: online first paint

On the four Phase 94 screens an unlocked native session can display a read-only
projection of fresh encrypted records while the gateway verifies access. Remove
on scope change, denial, expiry or live replacement. Never infer permissions,
register versions or publication rights from a snapshot. Refresh assigned
rosters with the section manifest. For personal timetable and homework reads
X-GG-Rows v2 carries up to 150 ordered content revisions, never tokens or data.
The authorized response determines membership. Integers reference the original
baseline; changed entries carry a revision and value. One bounded disposable
baseline per endpoint, separate from pending work. No new tables.

### Phase 96: push invalidation

The queued FCM alert may include gg_refresh = scope:recipient:event.
Scope is homework, timetable, roster or notices. Recipient and event are
the first 16 SHA-256 bytes in hex of institutionId:profileId and delivery ID
respectively. These are routing hints, never authentication or query inputs.
Keep the latest hint per recipient and scope in app preferences, up to 40
recent pairs. Older per-scope entries are read during upgrade. Periodic
checks remain necessary for eviction or missed delivery. Do not rely on
receipt of an alert for access revocation.

The unlocked trusted page compares the active recipient, coalesces for 400 ms
and checks permissions, network and data saver before requesting revisions.
The encrypted scoped snapshot records the event observed before the fetch
only after a successful merge. A later event triggers another check. Server
membership remains authoritative. The separate recover-v1 write queue signal
is unchanged. No new endpoints or migration.

### Phase 97: transactional invalidation

Migration 186 lists the source tables. AFTER triggers enqueue old and new
audience keys in mobile_change_events in the writer transaction. Unique
transaction/scope keys combine bulk changes. The gg_delivery wakeup is
delivered on commit; normal worker ticks cover lost wakeups. GPS-only trip
updates do not enqueue changes. No notification text or device tokens are
stored in either outbox.

The device-token endpoint accepts deviceMetaJson.changes=1. The API derives
changeRole and changeScopes from authenticated permissions and feature flags.
Workers expand up to 100 events per pass atomically with SKIP LOCKED and
route by institution. Notices include former recipients for removals.
Scope may be campus-wide when assignments disappear. Claim rechecks device,
profile, role, account and regional ownership. Hints convey no record IDs
and never grant data access. Normal authenticated reads remain authoritative.

mobile_change_delivery coalesces per school/device/domain. Each replacement
gets a fresh generation. A five-minute lease and generation/attempt match
prevent stale acknowledgements. Failed attempts wait 30/60/120/240 seconds.
Inspect attempts >= 5 for exhausted deliveries and mobile_changes worker
health for failures. Successful rows are deleted; hourly cleanup removes
expired work after 24 hours. With Firebase disabled no pushes are attempted.
changes-v1 is a silent invalidation, not recover-v1 and not a user alert.
An offline working copy with a different signal must be prepared again;
pending mutations retain their independent encrypted queue and conflict rules.

On authenticated mobile pages, load missing native feed or roster readers
only for eligible signals. Do not start extra periodic timers on those pages.
Retry failed reads after 5, 20 and 80 seconds, without replaying visible
form updates. Recheck the profile, ward and read epoch before acknowledging
a refresh. Locked clients only retain markers; private reads wait for unlock.

## Phase 101 workflow recovery

Native navigation falls back on connectivity failure or a trusted main-page
5xx, not an authorization denial. Marks, lesson planning, boarding, hostel
attendance, library transactions and kit distribution use the selected
module's prepared records, not the full online administration screen.
Prepare the selection online first. Roles without a grant do not gain one
through offline mode. Payments and unsupported actions require connectivity.

Opening Facilities > Work orders prepares the first 25 orders of the
current page. Only eligible staff can report problems, managers assign
unassigned orders, and managers or assignees start and complete work.
Migration 191 restricts operation names. Existing domain transactions
recheck permissions, campus, assignments and versions. Verification,
cancellation, contracts, bills and approvals still require a connection.
Do not rely on queued transactions for urgent dispatch.

Migration 192 permits campus support tickets, replies, escalation and
reopening, physical verification observations, and campus governance
creation, updates and inspection findings. The online list prepares new
ticket entry; opening a ticket prepares its allowed responses, not its
history. Family tickets require a current child link at submission. Asset
observations cover the open round's current page; repeated counts conflict.
Select a campus in Governance to prepare its current register page and
responsible profiles. Institution-wide governance, final decisions, asset
transfers, closing rounds, evidence uploads and financial actions stay online.

Native downloads use images=true, media=true and multiple=true outside data saver mode.
One candidate per feed (notices and homework separately), up to eight
private files per record sharing 4 MiB. PNG, JPEG, PDF, MP3 and MP4 only.
Every file must pass authorization and size checks before any bytes from
the bundle are returned. Each has separate encrypted chunks; acknowledgement
requires loading each attachment and reaching the last page of each PDF.
This is not proof of reading or playback. External URLs, incomplete sets,
older clients with multi-file records and other formats require connectivity. Selection occurs
before file access, so an oversized first candidate may leave no saved file.
Older image-only clients retain the two-image 128 KiB limit. Private file
access and header checks precede transfer. These are not malware scans.
Migration 190 updates notice versions when attachments change.

Encrypted feed storage has a 24 MiB budget. Media uses 512,000-character
chunks keyed by revision and scoped to the same identity, ward and access
epoch. Expiry is at most eight hours, or earlier if the notice expires.
Refresh offline data manually to request missing chunks. PDF.js renders
pages to canvas without forms, links or external viewers. Password-protected
documents and unsupported codecs need online review. Run
`npm --prefix api run test:ui` for PDF and offline workflow checks.

Workflow batches expire eight hours from the first queued entry, including
items added while a conflict remains. Check the displayed deadline.
On reconnect accepted entries leave the queue. Conflicts require review in
Sync Center and do not automatically replay with new entries. After pending
items settle, retry an individual entry with its original ID and timestamp
or discard it explicitly. If the server record changed, compare online and
re-enter the corrected transaction; there is no force overwrite.

Migration 193 adds campus accreditation cycles, indicators and assessments.
Prepare the selected draft while online. The encrypted selection includes
indicator IDs, labels and targets, owner options and the current revision,
not review history or supporting documents. Queue one edit per draft and
refresh it after sync. Evidence, institution-wide changes and review decisions
require connectivity. Replays check current permissions and campus scope.
