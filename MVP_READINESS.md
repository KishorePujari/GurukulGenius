# Gurukul Genius MVP 1.0

**Decision: not yet approved for launch.** MVP-01 freezes scope. It is not a
school acceptance, deployment, billing change or mobile release. No new modules
until MVP-08 unless the pilot owner records a launch blocker here.

## MVP-30B: Mandatory communication and intelligent delivery

- Applied migrations 241 and 242 locally. Restart the regional API and notification worker together, then install the updated mobile builds. No manual preference reset or retroactive broadcast is needed.
- **Personal Settings > Notifications** lists required categories without switches. Eligible parents receive private messages, homework, absence/late alerts, fee reminders and SOS alerts. Existing staff duty rules apply. High/urgent circulars bypass personal opt-outs; ordinary circulars, general announcements and class discussions remain optional unless locked by policy. Eligibility, campus access, institution blocks and feature switches still win. No new recipients or external channels.
- **Messages** retains pin/archive and optional group mute. Old private mutes no longer suppress required alerts. Message reads clear matching new chat alerts only; a worker that sees a read receipt skips that push. Previously dispatched pushes cannot be recalled.
- Open conversation: refresh in place. Other screens: unread badge and in-app banner. Background: generic push opens Messages after unlock. The mobile settings shortcut uses system sound/vibration controls. Existing queue retries, offline sends/reads and inbox reconciliation remain in use; OS permission, connectivity and provider expiry still affect delivery.
- Passed locally: API typecheck, rollback fixtures (`npx tsx scripts/check-year-setup.ts`), `node scripts/check-chats.mjs`, `node scripts/check-alerts.mjs`, `node scripts/check-offline-screens.mjs`, Android debug build and iOS simulator build.
- Xiaomi: foreground update and read without duplicate; minimized notification in about 5 seconds. The first locked test took 106 seconds. After switching Android chat pushes to system display, two test notifications posted in about one second each while locked and remained unread. These are samples, not a delivery guarantee.
- Xiaomi: tapping the newest alert opened the correct teacher conversation after unlock without manual selection. Both replies were visible, both delivery and read receipts were recorded, and neither device notification remained. In-place update preserved the app UID and both database files.
- Xiaomi on Homework: one teacher reply showed an in-app banner and both counts went from 0 to 1. During a test API outage (Wi-Fi remained connected) counts stayed at 1. Restoring the API showed another banner and both counts reached 2 on the same page. Both replies stayed unread until the chat opened, then both counts cleared and receipts were recorded.
- Shared fallback: from api run `node scripts/check-inbox-reconnect.mjs` with Chrome and Playwright WebKit installed. Chromium and WebKit passed simulated offline/online, API failure/recovery and count clearing at 360, 390, 768 and 1366 px with streaming disabled. The shared fallback fix postdates the Xiaomi test.
- Pending: physical iOS and other Android manufacturers, device network loss and reconnect, phone settings and quiet delivery. Confirm optional group mute and institution blocks on pilot profiles.

## MVP-30A: Messages

- Open **Messages** from mobile navigation or Alerts. The existing family service lists current assigned teachers and linked families only. No directory of personal numbers. One campus is selected automatically; multi-campus users can switch. Existing primary actions remain in the menu.
- Search conversation names and latest previews. Filter unread, group, private or archived chats; pin, mute optional alerts, archive, quote an accessible message and load older messages. Mobile uses a list and a chat with a back arrow; desktop uses two panels. Teachers control class replies. School-wide parent messaging hours are optional under **Alerts > Manage** for authorized institution leadership. Emergency channels are unaffected.
- Text drafts remain unsent until Send. Explicit offline sends and reads use the mobile encrypted workflow queue, with membership, policy and time rechecked on replay. Room list and opened history use the existing eight-hour private cache. Load the chat online first. A queued message is not a delivery confirmation. Review rejected work in Sync Center.
- Messages: one JPEG, PNG, PDF, supported MP4/WebM or Ogg audio per message, up to 8 MiB. Installed mobile apps can queue attachments for an authorized saved conversation; web requires a connection. Voice notes use the device file picker, not an in-app recorder. Photos reuse authorized student thumbnails for teachers; other contacts use initials. Delivery means the app fetched the message or preview, not push delivery.
- Applied migrations 239 and 240 locally. Restart the API and workers together and rebuild bundled apps before testing. From `api`: `node scripts/check-chats.mjs`, `node scripts/check-alerts.mjs`, `node scripts/check-offline-screens.mjs`, `node scripts/check-navigation.cjs`, `npm run typecheck`, `npm run test:release`. Local development only: `npx tsx scripts/check-year-setup.ts` runs rollback fixtures.
- Xiaomi: verified the corrected build with the API disconnected. One private text changed from "Waiting to send" to "Sent" about nine seconds after reconnection without refresh, reopening or a draft warning. One server copy. After an in-place update, verified both messages in the same private chat: the authenticated test teacher's reply appeared on the left (white) and the parent's outgoing message on the right (green).
- Pending pilot acceptance: paired physical Android and iOS devices, locked-screen retry, real push navigation, file picker and media playback, reconnect after membership change. No new staff, student or department chat permissions, standalone moderation console, or unrestricted cross-role directory.

## MVP-30: Alerts and communication

- Alerts opens on Pending. Unread messages and outstanding homework submissions, circular responses and notice acknowledgements remain separate: reading is not consent. All, Read, Archived and group read actions reuse the inbox.
- Messages opens existing family conversations. Manage exposes only permitted online tools. Personal Settings links to campus message choices.
- Mobile saves recent active alerts in the existing private eight-hour workspace. Offline reads queue specific message versions, not future alerts. Full history requires a previously opened conversation or a connection.
- No schema change. Migration runner completed. Restart API and notification workers together and rebuild mobile bundles before device acceptance.
- From `api`: `node scripts/check-alerts.mjs` (Chrome fixtures), `node scripts/check-offline-screens.mjs`, `node scripts/check-dashboard-tabs.cjs`, `node scripts/check-navigation.cjs`, `npm run test:release` (disposable database).
- Still to verify on Android and iOS: real push to a locked phone, multiple children, opening linked work, and reconnecting after reading offline while a newer message arrives. Check that the new message remains unread.

## MVP-32B: Offline reliability and release acceptance

Implementation verified locally; **not signed off for release**. The eight
checks below use existing school/release-scoped pilot approvals. A ticket
reference is operator attestation, not automatic proof. Attach redacted
results, candidate build IDs, OS versions and observed timings to the ticket,
never student data, tokens or message bodies. Do not reuse 32A evidence.

- [x] Local migration runner exited successfully. Fresh PostgreSQL applied
  through 244. Existing pilot_acceptance and encrypted job formats suffice.
- [x] From api: npm run typecheck, npm run test:release and npm run test:ui
  passed. Includes concurrent teacher draft and parent leave replay, revoked
  installation, school isolation, approval/revocation, 100 independent bridge
  handoffs, rejected 101st, lost slot restoration, slot reuse, add/edit/remove,
  rejected duplicate manifest and unchanged revisions. Browser bridge tests
  are simulations, not operating-system scheduling tests.
- [x] Android debug assembly and unit tests passed (208 unique scheduler IDs,
  including the original 20). iOS Swift sources type-checked against the
  iOS 26.2 simulator SDK with SQLCipher, not a signed archive or device run.
  Both platforms exclude completed receipts from waiting counts.

### Required candidate evidence

Use linked synthetic staging accounts. Test normal controls; never force a
worker, reinstall or manually refresh during automatic recovery checks.

1. [ ] Background: minimize and lock. Separately interrupt the API with Wi-Fi
   up and disconnect the network for 20 minutes. Restore, measure automatic
   delivery before reopening. Repeat across process restart and reboot;
   record first unlock and any OS deferral separately.
2. [ ] Roles: save Parent leave and a switched Teacher private draft offline;
   reconnect in another role. Verify one receipt each, no publication, no
   wrong-role copy, and correct school, campus and child.
3. [ ] Queue: exceed six independent writes, interrupt handoff, retry, edit
   one pending draft twice and introduce a server conflict. Verify no loss,
   duplicate or silent overwrite. Dependent edits and missed handoffs can
   require resume. Replay is limited to eight hours or earlier grant expiry.
4. [ ] Deltas: add, edit and remove roster and notice records while away.
   Check active views, cached photos, transferred revisions and cold start.
5. [ ] Workflows: run each eligible [route](MVP_OFFLINE_ROUTES.md) and
   supported action with provisioned staging records online and offline,
   including attachments. Record role and result per row. Payments and
   platform administration remain online; bundling alone is not coverage.
6. [ ] Access: switch schools, campuses, roles and siblings; revoke device
   or membership while disconnected. Verify denial on reconnect, expired
   grant lockout offline and no stale callbacks or unauthorized replay.
7. [ ] Devices: repeat on Xiaomi, a second Android manufacturer and physical
   iOS using matching candidate builds. Record default battery settings.
8. [ ] CI: link the passing candidate run. Route snapshot and chat tests are
   included in test:ui; CI also runs Android unit tests and Swift parsing.
   Require signed build checks separately.

## MVP-32A: Unified cross-role transaction recovery (device acceptance pending)

- [x] Applied migration 244 locally and on disposable PostgreSQL. Deploy
  migration and API together before updated mobile bundles. Scope encrypted
  drafts by institution, profile, role, campus and kind. Legacy rows without
  a unique role remain encrypted and unassigned; review before reassignment.
- [x] Shared homework/communication draft controls use the verified workspace
  outbox for authorized switched staff. Save/clear only, no publication,
  attachments or chat dispatch. Check both installations, destination access,
  campus, request ID, age and revision. Mutation and receipt commit together.
  Existing primary draft endpoint remains supported.
- [x] Encrypted overflow and isolated dispatch for existing workspace actions;
  receipt-ordered draft edits, interrupted batch restoration and independent
  primary draft/attendance recovery. Six native slots, at most 100 workspace
  entries subject to storage limits. Replay within eight hours and grant;
  switched local save retained at most seven days within the grant.
- [x] Typecheck, PostgreSQL release tests, browser UI suite and targeted Android
  and iOS bridge simulations: denial, replay after clear, conflict, queue
  overflow, consecutive edits and missing native job recovery. Android debug
  build passed; Swift worker syntax checked, not an iOS build.
- [x] Xiaomi 25057RN09I, MVP-32A debug APK updated in place. With Wi-Fi on
  and the API tunnel removed, switched Parent to Teacher and saved a private
  homework draft. Confirmed the app was hidden and the server had zero copies
  before restoring the tunnel. Android retried automatically (HTTP 200 and
  receipt=ok about 31 seconds after queueing). PostgreSQL: one matching
  Teacher draft and receipt in the correct school and campus, no Parent copy
  or published assignment. No reopen, refresh or manual worker trigger.
- [ ] Repeat locked, with actual network loss, a concurrent Parent action,
  revoked access and conflicts. Verify on physical iOS as well.
- [ ] Pending overflow and dependent edits require shared queue reconciliation
  to enter native slots. A killed app may need resume. Only provisioned actions
  are eligible; primary-only administrative selections are not made available
  to switched profiles. Payment execution and platform settings remain live.

## MVP-32: Shared controls and incremental family records (acceptance pending)

- [x] [Screen inventory](MVP_OFFLINE_ROUTES.md): 113 HTML routes. 18 saved
  routes, 11 pages with scoped actions, Dashboard and Sync Center. The other
  82 are outside those registries, not necessarily eligible for local use.
  This is a static audit, not 113 end-to-end tests. Regenerate with
  `node api/scripts/audit-offline-routes.mjs` from the repository root.
- [x] Removed the standalone reader asset, alternate register and generic
  family summary screen. Use the existing pages for student lookup, tasks,
  fee summaries, library loans and exams. Keep switched-profile pending jobs
  and review actions on the Tasks tab. First authentication, payments and
  privileged platform configuration remain online.
- [x] Selected work stays inside each of the 11 page containers. Draft marks
  share score controls and new support tickets share the normal field builder.
  Check profile, role, school, campus, child where applicable, read epoch,
  expiry and change markers before using saved work. Queueing is not server
  acceptance. Do not use stored transport events as live safety information.
- [x] Switched Alerts use the existing inbox, scoped revision feed and queued
  receipts. Up to 50 non-archived threads, 500 characters per message; family
  projections require explicit child metadata. Pending reads apply only to
  the matching message. Recheck grants and scope on replay. Deploy the API
  before updating mobile bundles. Local migration runner completed with no
  pending migrations; no schema change required.
- [x] API typecheck, disposable PostgreSQL release suite (including sibling
  isolation and unchanged alert revisions), page checks, browser simulations
  of both mobile bridges, saved screen checks and queued workflow replay.
  Workflow harness mounts page markup with bootstrap stubbed; not a device test.
- [x] Replaced the separate editor registry's field definitions with page
  controller builders for marks, lesson planning, boarding, hostel roll,
  library issue/return, distribution, facilities, support, asset checks,
  governance and accreditation. Saved selections use the existing page;
  after verification restore live controls, with confirmation before discarding
  an open edit. The queue isolates submit events from live page handlers.
  Chrome checks exercise 13 queued operations, conflict review and profile
  invalidation. Facilities additionally exercises real page bootstrap,
  reconnect with unsaved input and revocation.
- [x] Replaced fee, issued-book and exam snapshot writers with scoped revision
  feeds on the existing download and verified switched-workspace endpoints.
  First provision requires connectivity. The family view covers up to 25
  invoices plus current-year totals and credit, 25 issued loans and 25
  current-year scheduled/published exams, with only the linked child's
  published result. Eight-hour display window, subject to earlier grant
  expiry. No checkout credentials or full class mark sheets. Browser tests
  simulate additions, unchanged revisions, removal and mismatched school,
  campus and child records. Deploy the API first; no schema change beyond
  existing migrations through 243.
- [ ] Not unrestricted UI parity: the shared selection binder still limits
  commands to provisioned records; remaining history, live catalogue actions,
  payments and approvals require a verified live session. Confirm all eligible
  actions and reconnect behavior per role outside the stubbed harness.
- [ ] Test cold startup, switches, revocation, family feed changes and locked
  background recovery on real Android and iOS devices before sign-off.

## MVP-31: Unified local-first data architecture (in progress)

- [x] Audited existing route coverage and reused the encrypted native records,
  workspace grants, revision protocol and transaction queues. No new schema or
  migration required. Deploy the API projections before rebuilding both apps.
- [x] Provisioned family Homework, campus Notice Board and eligible Circulars
  feeds use normal page controls with a shared scoped collection reader.
  Primary feeds subscribe to committed changes instead of replacing a preview.
  Background verification compares the profile and effective access; a denial
  removes the displayed records. Switched contexts use their workspace reader.
- [x] Project homework class/section/subject and circular metadata into synced
  records. Reuse queued receipts, acknowledgements and supported poll answers.
  Other responses still require live authorization in the correct profile.
- [x] Remove the temporary preview handoff for provisioned screens. Start
  the normal teacher homework editor and attendance register from scoped
  records. Reuse private drafts, publication and attendance queues. Refresh
  management lookups outside the editor and guard unsaved register edits.
- [x] Use the existing family attendance calendar, leave history, homework
  calendar, homework and circular detail controls with saved records. Refresh
  subscribed collections in place and remove details when records disappear.
  Full-year schedule selection and class comparison need verified connectivity.
- [x] Use the same Messages conversation UI before and after verification.
  Scope saved history pages by workspace, campus, room and cursor. Support
  row changes for the room list and latest history on compatible clients.
  Validate the supplied child against linked students on the server.
- [x] Chrome simulated storage: normal controls before bootstrap and denial
  cleanup on 12 routes, in-place homework replacement, private draft,
  register, chat and conflict replay checks. Chat layout: 360 and 1366 px,
  both design modes, light and dark. TypeScript and release checks passed.
- [x] Manage Homework: use the existing list, filters, pagination and editor
  for provisioned teacher-owned published assignments. Retain recipients,
  homework ID and original revision. Reuse publication replay, including
  attachments, approval policy and atomic owner/campus/revision checks.
  Creating a new copy is still a separate action. Draft, closed and archived
  edits and changing publication scope are not offline operations.
- [x] Grading: provision the roster and latest attempts for up to five
  eligible assignments per feed (500 roster entries and 240,000 JSON bytes
  across review sets; omit oversized sets rather than truncate). The normal
  detail form queues marks, feedback and outcomes per student and checks
  attempt ID/version and assignment revision on replay. Primary teachers can
  also use unexpired review snapshots from details opened online.
- [x] Messages: follow decreasing cursors beyond four 30-message pages,
  yielding every four pages. Pause background paging when hidden, offline
  or saving data. Earlier pages remain available on demand within the
  encrypted storage lifetime and device budget. Prefetch sends no read
  receipts. Changed cursor boundaries can require additional downloads.
- [x] Reuse normal chat and homework controls for saved files. Recheck
  encrypted chunks on open; missing/expired copies require connectivity
  and fresh authorization. Homework and notices support targeted recovery
  in the selected workspace. The 8 MB supported-media budget and eight-hour
  media expiry still apply. No permanent or unbounded offline archive.
- [x] Switched teacher answer files: request by campus, assignment revision,
  student, submission and attempt version, never by an arbitrary client path.
  Require verified installations, effective teacher access, assignment
  ownership and private-file authorization. First download requires a
  connection. Deploy the updated API before rebuilding both mobile bundles.
- [x] Browser simulations: check-chats.mjs (181 messages, expired image
  replacement and offline reuse), check-offline-media.mjs (PDF recovery,
  missing chunks and context changes), check-school-workspaces.mjs (Android
  and iOS adapters, switched teacher opens an answer twice with one request).
  check-tenants.ts tests a real PDF response and refuses unverified device,
  wrong campus, wrong student and stale assignment revision. The API fixture
  uses an active teacher; the switched browser fixture mocks the response.
- [x] Release fixture: teacher versus non-owner projection, other-campus
  grading denial, duplicate and stale grades, edit with attachment replay
  and missing/stale revisions. Browser checks cover editing, marks, two
  separate grades under a switched teacher, older chat pages and reopening
  an image offline without a second download. No schema change. Deploy API
  before bundled clients and allow initial provisioning while connected.
- [ ] Verify native storage pressure on long histories, unsupported files,
  cross-school answer retrieval on devices, first provisioning, real background
  replay, schedule and leave details and other server-only actions. Library,
  exams and fee readers still use saved snapshots. A provisioned subset does
  not prove full parity or delta-only traffic.
- [ ] Verify on physical Android and iOS: start with and without connectivity,
  compare normal controls, switch roles/schools/campuses/children during sync,
  replay pending actions exactly once, remove access and check for stale data.
  Measure request payloads after provisioning, including unchanged files.

Regression checks from api/: node scripts/audit-offline-routes.mjs,
node scripts/check-school-workspaces.mjs, node scripts/check-offline-screens.mjs,
node scripts/check-offline-workflows.cjs and node scripts/check-chats.mjs.
Browser bridge fixtures do not establish hardware or full role coverage.

## MVP-29B: Offline school, campus, role and child selection

**OPEN: full offline parity.** [Agreed contract](specs/architecture/offline_sync_strategy.md#mobile-offline-contract-agreed-target-not-implementation-status).
Record build, platform, scenario and observed result for each gate. Keep
simulation results separate from Android and iOS device evidence.

- [ ] Same bundled pages, authorized menus and dashboard after switching
  Teacher -> Parent -> another child -> Teacher, including school/campus
  changes. Repeat after cold unlock, both offline and with API unreachable.
- [ ] Leave work pending in two roles. Reconnect without reopening or manual
  refresh. Verify one server commit per action in the original scope, correct
  receipts and no data, files or badges crossing contexts.
- [ ] Measure repeat login and switches: no full roster or unchanged media
  downloads. Verify additions, edits and removals including lost access.
- [ ] Verify expired, denied and revoked access cannot expose saved records
  or submit pending work under a different identity.

### Shared-screen cutover

- [x] Removed the alternate role-switch dialog, dashboard, menu builder and
  transaction forms. Verified profiles use the bundled shell, role navigation,
  dashboard and normal page controllers. The existing school delta includes
  campus permissions, disabled features, editor options, attendance policy and
  employee leave context. Deploy the API before both app bundles and provision
  online. No database schema change.
- [x] Chrome, simulated Android/iOS record bridges, minified assets:
  `node scripts/check-school-workspaces.mjs` passed. Includes the real
  dashboard, targeted and scheduled Homework editor, two files, private
  draft restore, rejection of a wrong-school link, and Take Attendance with
  approved leave preserved. Alternate-profile private drafts are device-only,
  scoped to the selected profile and campus and bounded by access expiry.
  Publications and registers use the separate authorized transaction queue.
- [x] `node scripts/check-offline-screens.mjs` and disposable PostgreSQL
  `npm run test:release` passed. API role and campus tests do not demonstrate
  every role's user interface or physical device delivery.
- [ ] Full parity remains open. Verify every role against its online menu,
  dashboard and actions. See MVP-32 for current primary-profile limitations.
  Alternate-profile screens without an authorized local adapter, including
  archived alerts and unprovisioned history, need connectivity.
  Employee settings and support are limited to saved leave and ticket creation.
  Verify cold startup, revocation, reconnect and locked delivery on both
  platforms before pilot acceptance.

### Partial implementation and evidence

- [x] Shared Android/iOS release assets, Chrome with simulated native bridges
  (`node scripts/check-school-workspaces.mjs` from api): offline Teacher ->
  Parent at a second school -> sibling at another campus -> bundled Homework
  feed -> Teacher. Original authenticated profile retained. Stale campus
  pointer blocked. Separate synthetic child requests and receipts passed.
- [x] Extended school projection: scoped calendar, timetable, notices,
  circulars and leave history with revision lists and authoritative removal.
  `npm run test:release` on disposable PostgreSQL passed, including unchanged
  second-school leave deltas, device denial, idempotent replay and unrelated
  child/campus denial. Local migration runner exited 0, nothing pending;
  disposable migrations through 242. No new schema. Deploy API before clients.
- [x] Typecheck, navigation and offline screen suites passed. Browser fixtures
  are not native builds or physical-device evidence.

- [x] Navigation regression: unavailable gateway with Wi-Fi still connected
  opens the saved role. A 403 does not trigger offline fallback.
- [x] Separate Xiaomi Sync Lab, synthetic native queue only: Parent acknowledged
  at 10.9 s; Teacher received 503 and retried the identical request at 32.2 s.
  This tests transport, not a school database commit. No manual worker trigger.
- [ ] Extended recovery after process death: without the temporary save service
  Android killed the lab for low memory. Both retries persisted but delivery
  was only observed after reopening. Do not claim unattended recovery here.

**Partial implementation, not full offline session switching.** Migration 238
applied locally. Deploy migration, restart the API, then distribute updated
Android and iOS bundles. Open the dashboard online first to provision records.

- [x] Native clients use the existing school download and profile selectors.
  Teacher, Parent and Student profiles returned for the signed-in account can
  open bundled Homework and Attendance pages when granted.
  Campus selection follows authorized profiles or available teacher groups.
  Children are shown individually. The encrypted selection can be restored
  on offline dashboard load, subject to the original session and access checks.
- [x] The target school verifies identified installations and can revoke them
  without switching the server session. New verified records use the shorter
  school policy (maximum seven days), bounded by the active native session.
  Legacy records without a verified device policy retain eight hours or
  midnight, whichever comes first. No remote revocation can take effect on
  a disconnected phone until revalidation or local expiry.
- [x] Online events re-fetch the open workspace. Removed children and denied
  workspaces close. Pages requiring a connection can resume through normal
  server profile selection after access and pending-work checks.
  Switching saved views does not transfer, replay or delete the owner's queue.
  Platform settings remain online only.
- [x] Local checks: npm run typecheck, npm run test:release (including destination
  device denial and preserved active profile), node scripts/check-school-workspaces.mjs
  (simulated Android/iOS: sibling separation, restored selection, pending work,
  stale permissions, expiry bounds), node scripts/check-offline-screens.mjs,
  Android debug build and Swift parse.
- [x] Verified non-company workspaces: scoped dashboard summaries, assigned
  teacher attendance for today, student leave, employee leave and support
  requests where authorized. Six independent pending submissions per device,
  separate from original queues. Automatic native retry within eight hours
  or the shorter workspace lifetime. Conflicts require review.
- [x] Isolated API test: secondary parent leave, idempotent retry, changed
  payload, wrong child/campus/role, device revocation and unchanged active
  profile. Simulated Android/iOS: independent sibling requests and receipts.
  Xiaomi debug update installed in place; UID and database file IDs retained.
- [x] Verified secondary profiles use the shared dashboard renderer for the
  assigned layout, greeting, supported shortcuts, lessons, scoped metrics and
  unread messages. Shared readers include Homework, family Attendance, Calendar,
  Timetable, Messages, Circulars and Notice Board. Deploy API before rebuilding
  both mobile bundles. Migration 243 applied locally for dashboard receipts.
- [x] Chrome release-asset fixtures (simulated Android and iOS bridges):
  child-specific 2 MiB chat PDF reassembled at bridge handoff, older saved
  messages opened, a 220 KB child homework PDF and poll choice queued, teacher
  publication targeting one student without deadline queued, dashboard edit
  queued and child-specific counts rendered,
  unchanged homework media retained across a text revision. Queueing in these
  fixtures does not prove delivery. API tests include denied parent publication
  and wrong-child circular and history requests. TypeScript, offline screens,
  Android debug Kotlin compilation and Swift syntax checks passed. Disposable
  PostgreSQL release run: 17,178 role decisions, 8,744 campus-denial cases.
- [x] Secondary school: authorized rooms use cursor pages beyond the initial
  previews. Personal dashboard layout supports reorder, reset and selection
  with revision checking. Authorized attendance widgets show campus totals.
  Teacher targeting uses assigned class rosters and rechecks current enrollment.
- [x] MVP-29B: queued messages and student answers support one file up to
  8 MiB. Teachers can attach up to eight files (8 MiB combined) to a new
  assignment, target students or choose up to 20 additional assigned sections
  in the same course, campus and academic year, and optionally schedule it.
  Reconnect before the scheduled time and within the queue lifetime.
  Missed schedules require review. School approval still applies.
  Primary workspace uploads appear in Sync Center; alternate roles show their
  own pending work. Transfers retry as a single request, not byte ranges.
- [x] Simulated Android/iOS release assets: two attachments including a
  2,500,000-byte PDF, schedule and extra section reached the native bridge.
  Disposable PostgreSQL: invalid files, past schedule, unauthorized section
  rollback, two authorized scheduled copies with file links, exact replay
  and changed-request rejection. Release suite, offline screens, typecheck,
  Android debug Kotlin and iOS simulator build passed. Local migration runner
  completed; reused migration 243 and earlier tables, no schema change.
  Deploy updated API before rolling out both mobile bundles.
- [ ] Verify native delivery and receipts for chat, notices, circular reads,
  acknowledgements, polls and assigned-section publications with/without due
  dates. Consent, registration and payments require a connection. History
  backfill requires foreground time and space in the shared 24 MiB feed budget.
  Test interrupted backfill, storage pressure, new replies during paging and
  native large-file retries. Older uncached pages and media need connectivity.
  Automatic chat media downloads cover four recent files within a size budget.
  On real Android and iOS hardware verify an 8 MiB send, locked-screen retry,
  offline role changes, revocation, approval and scheduled delivery. Larger
  homework files and school-wide dashboard assignment still need online access.
- [ ] Verify dashboard reset, layout conflicts, campus attendance totals, multi-campus
  staff selection, school-specific periods/leave types, grant expiry, repeat
  login traffic and unattended recovery on both platforms. Alternate profile
  feeds remain bounded projections, not complete academic-year datasets.
- [ ] Verify on real Android and iOS devices: Teacher with pending attendance
  to Parent to sibling to Teacher, app lock, expired access, disconnected
  startup, API-only outage, reconnection, revocation and cross-region routing.

## MVP-29A: Intelligent storage and bandwidth optimization

Migrations 235–237 applied locally. Deploy migrations and API before the new
web/mobile bundles. Back up the private objects **and** database together;
older API versions cannot read archived evidence or compressed local PDFs.

- [x] Managed student and staff photos use opaque versions. Attendance roster
  deltas include the photo reference and version, not the image. Attendance,
  staff lists and personal settings reuse 96 px previews in the scoped native
  database. Same version and valid context: no image request. Missing, changed,
  expired or evicted: fetch when online and authorized. No persistent photo
  cache for company profiles, browsers or unversioned legacy URLs.
- [x] Teacher prefetch uses two workers, at most 48 missing previews per pass,
  skips data saver when reported, and shares in-flight requests with visible
  images. Academic lifetime (8 hours if unknown), access policy and disposable
  feed budget apply. No queued work is evicted to make room for images.
- [x] JPEG resizing before eligible uploads. Large proxied homework and notice
  attachments support 384 KiB parts; retry the same file within the ticket
  window to resume or reuse a completed attachment for the same profile,
  school and record. Server verifies the complete digest. Direct signed uploads
  keep their existing flow. This does not extend offline draft size limits.
- [x] Local managed PDFs of at least 64 KiB use lossless compression before
  encryption if savings exceed 5%. Quotas report logical bytes, not disk space
  or measured bandwidth. Storage groups show unique objects including previews;
  objects shared across categories may appear in more than one group.
- [x] New bill, governance and quality evidence uses encrypted managed objects.
  Existing database evidence remains readable. In api, run
  `npx tsx scripts/archive-evidence.ts <institution-uuid>` for counts; after
  backup, append `--apply` for up to 100 per category per run. Verify counts
  and authorized downloads. No existing local evidence needed conversion.
- [x] Local checks: typecheck, test:storage (fresh PostgreSQL migration replay,
  photo revisions, interrupted transfer, PDF round trip, cross-school and
  campus denial), check-offline-screens.mjs (mock native photo in attendance).
- [ ] Rebuild Android/iOS. On devices test repeat visits, replacement at the
  same URL, removal, account/campus switching, eviction, and interrupted upload.
  Validate production object storage, restore and lifecycle rules separately.

## MVP-29: Universal Offline-First Architecture

**Partial rollout, not universal parity.** Deploy the API before updating Android/iOS.
Local migration 234 applied: extends the receipt allowlist for homework submission,
evaluation, publication and employee self-leave in the existing queue. Older clients continue
to request the original short windows. This section supersedes MVP-28 feed limits.

- **29A/B** [Route inventory](MVP_OFFLINE_ROUTES.md): 113 HTML files. 18 saved
  readers, 11 prepared routes, dashboard and sync center. Other pages are not
  certified offline. Run `node api/scripts/audit-offline-routes.mjs` at repo root.
  This checks client registrations and static dependency references, not all API calls.
- **29C** The native downloader opts into academic manifests. A unique active
  current year containing today (up to 401 days) is resolved on the server. Else
  use the legacy windows. Date-bounded family marks, leave and published events,
  assigned published homework and personal timetable use ID/revision deltas;
  missing IDs disappear. Limits: 1,000 assignments/events per feed, 500 leave
  requests, 300 current visible notices/circulars each. Authentication expiry
  is independent of storage. Device capacity and retention (up to 366 days)
  still apply. Secondary school snapshots remain shorter, read-only projections.
- **29D/E** Assigned roster search requires student and attendance grants.
  Saved homework detail/calendar and recipient circular detail reuse existing
  saved data. Family-only fees summary, selected exam schedule/published result
  and first issued-books page require opening the corresponding selection online
  and last at most eight hours. No account credentials, payment controls or raw
  API replies in these projections. Saved timetable supports week selection.
- **29F/H** Retains prepared marks, lessons, boarding, hostel, library, store,
  facilities, support, assets, governance and accreditation. Open the relevant
  selection online first. The durable queue survives a failed scheduler handoff;
  review conflicts in Sync Center. Reconciliation validates scope and individual
  receipts. Existing queue expiry still applies; do not assume indefinite retention.
- **29G/I** Large academic feeds use separately encrypted immutable parts and
  a versioned manifest. Incomplete reads fail closed. Disposable budget 24 MiB;
  up to four missing media bundles requested per feed per refresh. Private files
  still subject to authorization, format, size, coverage and expiry limits.
- **29J** Local checks in api: `npm run typecheck`, `npm run test:pages` (113
  visual smoke checks, not offline proofs), `npx tsx scripts/check-academic-download.ts`,
  `node scripts/check-offline-screens.mjs`, `node scripts/check-offline-parts.mjs`,
  `node scripts/check-offline-data.cjs`, `node scripts/check-offline-media.mjs`,
  `node scripts/check-offline-register.cjs`, `node scripts/check-offline-workflows.cjs`.
  Offline-data, mobile-session and workflow tests passed including local database
  receipt tests with GG_TEST_RECEIPTS=1. Android debug Kotlin compiled; Swift
  database source parsed only. Browser fixtures simulate native storage.

- **Follow-up:** Family homework supports text, classroom completion and small
  answers (JPEG, PNG or PDF, 140,000 encoded characters maximum, subject to the
  shared queue budget). Teacher review uses a previously opened assignment.
  Replay checks assignment revision, attempt and update version. A separate
  confirmed action queues publication of new single-section work. School approval
  rules still apply; private drafts do not publish. Server receipt time determines lateness.
- **Private saved views:** Previously opened inbox and conversations, family text drafts
  (never automatically sent), employee leave balances and self-application on
  campus profiles, and previously opened family invoice receipts (50 per year
  selection, display only). Eight-hour ceiling. Reconnect to send messages,
  change settings, cancel leave, print official receipts or pay.
- **Downloads:** Explicit save on homework/notice attachments requests one
  authorized bundle up to 8 MiB. Automatic bundles retain the 4 MiB budget.
  Dashboard provisioning retries on connectivity and visibility restoration.
- **Verification:** 18-route browser suite including teacher review, consent to
  publish, message drafts, leave and receipts; 113-page smoke check; TypeScript;
  academic SQL, school-workspace, feed, media and 25 workflow tests including
  PostgreSQL rollback for all new operation codes. Not live end-to-end writes.

**Open work:** large answer uploads, scheduled or targeted publication with files,
full employee self-service, official family document downloads, automatic
provisioning beyond previously opened selections, secondary-school write access,
initial sync performance under load and coverage beyond feed limits. Verify real
device cold start, account changes, expiry, storage pressure, locked-screen retries,
reconnection and role coverage before sign-off. Payments, final approvals, live
tracking and platform/institution/campus configuration remain online.

## MVP-28: Unified Mobile Experience and Offline UI Parity

**Shared client implemented; physical device acceptance pending.** Local migration
runner completed successfully. No new tables, migration, permissions, sync feed
or additional API fetches required. Rebuild Android and iOS to ship the web assets.

- 28A: Shared seven-column month view with date selection, text labels, status
  letters and details. Missing records are never counted as absences.
- 28B: Parent/student Attendance uses the calendar live, in preview and with saved
  records. Live summaries show daily status counts. Saved marks cover the existing
  rolling 31 days with period detail and expandable history; counts describe days
  by displayed status, not a new attendance percentage. Leave requests retain
  the form and history with a calendar and status filter. Teacher roll call unchanged.
- 28C: Homework Calendar opens locally for saved deadlines; undated tasks stay in
  the feed. Timetable offers day/week selection. Saved Academic Calendar shows
  published events (up to 40 in the next 90 days), not inferred working days.
  Full term rules and teacher schedule management remain on the live screen.
- 28D/E: Saved circulars show response/deadline status with existing queued actions;
  Notice Board retains shared cards, search and receipts. Saved family workspaces
  use attendance calendars; other profiles remain read-only until server selection.
  Saved previews are non-interactive until access is resolved. No fallback to another
  child's records. Online-only approvals, payments and registration remain online.
- 28F: Passed in api: `node scripts/check-offline-screens.mjs` (nine screens,
  reconnect, denial, replacement and outage scenarios; saved attendance layout at
  320, 390 and 1366 px in Classic/Wow Light/Dark), `npx tsx scripts/check-bandwidth.cjs`
  (live mixed marks, one summary request and isolation), and
  `node scripts/check-school-workspaces.mjs` (simulated Android/iOS isolation).
- Pending: real Android/iOS builds and device checks for both children, month
  boundaries, long labels, screen readers, queued work and reconnection across
  all four modes. No pilot sign-off or production deployment.

## MVP-27: Academic Calendar, Holidays and Working Days

- Migration 232 applied locally. Restart the API and notification worker with `npm run dev:all` from `api`. Rebuild mobile bundles before device testing.
- Main menu > Calendar shows published dates. Academics > Manage Calendar uses the existing timetable permissions, draft, history and publication review. Publishing also publishes any outstanding timetable and substitution edits for that campus/year.
- Select weekly days, alternate Saturdays, holidays, vacations, make-up timetables, emergency closures, half-day closing times or informational events. Apply campus-wide or to selected sections. A half-day omits the afternoon register and periods ending after closing.
- Copy or import dates previews one destination draft at a time. Use exported JSON or another authorized draft. Review shifted dates, skipped conflicts and campus-specific exceptions. Weekly settings do not transfer. Calendar publication defaults to a generic campus-wide alert for teachers and families; uncheck it if inappropriate.
- Passed: TypeScript, 27 focused tests, isolated PostgreSQL release checks (`npm run test:release -- --calendar`), offline browser harness, both calendar pages across desktop/mobile Classic/Wow Light/Dark (synthetic fixtures).
- Pending pilot acceptance: review school dates and rollover, test actual push delivery and linked-child offline refresh on physical Android and iOS devices. No production deployment or school sign-off.

## MVP-26: Intelligent Notice Board

- Migration 231 applied locally. Restart the API and notifications worker together with `npm run dev:all` from `api`. Rebuild mobile bundles for device testing. No new permission, school plan or menu entry.
- **Main menu > Notice Board**: addressed live posts only, pinned first and urgent first within each group. Search, paging, media, optional acknowledgements and automatic expiry. The selected child controls class visibility and family status.
- **Communication > Manage Notice Board**: filter drafts, scheduled, published, expired or archived posts. Choose a campus and roles or select whole classes/individual sections for parents and students. Teachers with management permission use their own assigned sections. Copy text starts a draft without files, pin or dates. Review the copied audience before sending.
- Choose Publish for immediate release or set Publish at and choose Schedule. Save Draft cancels scheduling. Files upload against a draft before release. The existing notification worker checks access, handles due posts, deduplicates accounts and queues generic notices subject to preferences. Previously published notices are not broadcast again by migration.
- Tracking uses current audience membership, not delivery confirmation. Either linked parent counts once per child; read and acknowledgement are distinct. Changes to text, acknowledgement requirement, campus, sections or attachments invalidate old receipts. Legacy receipts are shared only for unambiguous child links.
- Mobile: up to 15 targeted notices in the encrypted incremental feed. Existing media limits apply. Offline reads and acknowledgements use the existing eight-hour replay window and are checked for access and revision at reconnect. Publishing and tracking remain online.
- From `api`, run `npm run test:release -- --notices` for a disposable database check of school draft isolation, shared guardian acknowledgements, sibling separation and one queued in-app notification per parent after repeated publication.
- Automated: both routes including the class selector and scheduling control at 390/1366 px in Classic and Wow light/dark; offline browser, selected-child queue and reconnect tests passed. Automated checks do not verify contrast or actual device delivery.
- [ ] Pilot: check real parent and teacher accounts on Android/iOS, siblings and campus changes, push delivery, offline media and acknowledgement replay, withdrawal, expiry and reporting latency at full school size.

## MVP-25: Circulars and family tracking

- Applied migrations 229 and 230 locally. Restart the API and notification worker together (npm run dev:all). Rebuild mobile bundles before device testing.
- **Circulars > Received** shows messages for the active audience. Managers use the same entry for Sent, Drafts, Approval, Scheduled and Reports. Use **New circular** to select recipients, save a campus group, attach files, pin or set an optional deadline, publication time and expiry. Copy resets recipients and attachments. Withdraw removes a publication without deleting its history. Linked collections retain their finance workflow.
- School settings default to teacher approval on, automated reminders off. Teachers target assigned sections. Leaders review teacher submissions; pending reminders run three hours before a deadline when enabled at publication with enough lead time. Changes to a draft reset approval.
- **Sent > Tracking** counts a parent audience once per targeted child. A read by either linked guardian counts; reading is not acknowledgement or consent. A guardian acknowledgement completes the family acknowledgement. First response wins unless two distinct guardian accounts must consent; that option requires two decisions, not two approvals. A negative answer is not permission. Students and staff have separate receipts. Anonymous choice polls retain participation but report only aggregate votes. Print or export progress and totals as CSV.
- The mobile saved feed supports queued reads, acknowledgements and choice polls. Access, audience, revision and dates are checked again on replay. Private title/message drafts require recipient and file review online. Consent, registration, publishing and management remain online.
- Automated: isolated two-guardian receipts, sibling separation, conflicting consent, anonymous vote totals, withdrawal and scheduled dispatch; offline acknowledgement queue checked for child and revision. Four Circulars routes at 390/1366 px across Classic/Wow light and dark, including parent navigation and the manager poll editor. These checks are not school acceptance.
- [ ] Pilot: test real teacher submission and approval, scheduled push and reminder delivery, linked siblings, two-guardian consent, file access, offline replay and withdrawal on Android/iOS. Review contrast manually and measure reporting latency with a full school.

## MVP-24A: Optional deadlines and homework types

- Migration 228 applied locally. Existing due dates and answer formats are preserved. No additional menu or institution setup.
- **Homework > Add Homework**: choose Practice (no response), Classroom (completion check) or Online submission (text, file, both or either). Activity format, such as Reading or Project, remains independent. Classroom remains the default unless customized.
- **Set a deadline** starts unchecked. Enabling it suggests tomorrow, adjusted by school working-day settings online. With no deadline, the calendar and family timetable use the publication day. No late flag or deadline reminder. Publishing notifications still apply.
- Practice never requires a submission or evaluation and is excluded from missing-work, deadline reminder and academic risk calculations. **Modify > Close homework** stops submissions and cancels pending reminders without applying unsaved edits.
- Verified: migration, all six type/deadline combinations, practice submission denial, clearing reminders, authorized closure, stale revision and parent closure denial, five Homework browser routes, offline Practice draft/feed tests and mobile web packaging. Physical device and school acceptance checks remain open.

## MVP-24: Intelligent Homework Management

- Migration 227 (`227_homework_workflows.sql`) applied locally. Use the existing notification worker (`npm run dev:all` in api for development) for scheduled publishing and reminders.
- One root **Homework** entry. Managers land on assignments, with Published feed, Calendar and Analytics in context. Families land on the linked learner feed. No separate management menu or new page.
- Teachers: check assignment and timetable defaults, lesson suggestions, next working day, total estimated workload, multi-section creation, selected learners and saved groups. Use as template copies instructions and options, not files or learner selections.
- School defaults: classroom work, teacher completion, 90-minute workload warning, working-day suggestions, approval and reminders off. Authorized company, super admin and chairman roles can change settings. With approval enabled, authorized leadership reviews requests before release.
- Test classroom completion, text/file responses, feedback, marks, resubmission, revision conflicts and correction history. Check a sibling or another campus cannot open a targeted response. Optional reminders target outstanding work before and after the deadline.
- Mobile: saved assignments and new private text drafts support offline work. Autosave does not publish. Attachments, publishing, submission, review, group and school policy changes need a connection.
- Automated checks: Homework browser coverage (five screens, desktop/mobile, Classic/Wow and Light/Dark), offline preview, replacement and denial checks, mobile web packaging and tenant regression fixtures.
- Still open: physical Android/iOS cold start and draft recovery (MVP-001), real-device scheduled notifications and school acceptance. Automatic translation is deferred; existing multilingual entry remains.

## MVP-19 to MVP-23: File storage and delivery

- [x] 19: Migration 226 applied locally. New student and staff photos, staff
  documents, leave evidence, homework and notice uploads use managed storage.
  Old files remain in place. Public logos are separate.
- [x] 20: Image optimization, photo thumbnails, file validation, scanner
  integration and deduplication within each school.
- [x] 21: Optional public asset CDN headers, private signed browser downloads
  and staged homework and notice uploads. Default delivery stays on the API.
- [x] 22: Encrypted mobile feed attachments use separate media revisions,
  bounded transfers and removal of superseded chunks.
- [x] 23: Subscriptions > Storage shows school usage, limits, warning level,
  estimated cost and retention controls. Monitor removes expired staging
  objects and old unreferenced managed objects, not school records.
- [ ] Before rollout: configure and test the production scanner, restore
  encrypted backups, test real provider CORS and URL expiry, confirm CDN
  cache bypass for private routes and verify offline media on both devices.
  Legacy files and failed-transaction orphan bytes need a separate inventory.

## MVP-18: Registration and Human Resources

- [x] Migrations 224 and 225 applied locally. Existing active HR requirements
  and category document codes merge into employee publications and existing
  drafts. Legacy columns remain for reference, not as a second editor.
- [x] Human Resources groups Employee Management, Employee Attendance,
  Leave Policy, Workflow Approvals, Salary Settings and Payroll Processing.
  Only enabled and permitted destinations appear. No duplicate HR Settings.
  Company roles, Super Admin, Admin, Campus Admin, Chairman, Principal and
  HR Admin receive a default directory grant where absent. Explicit disabled
  grants remain disabled. No new payroll or HR management grants.
- [x] Employee settings support teaching/non-teaching, employment type and
  role conditions. Document checklists record Received or Verified; they
  do not upload files or independently verify a document. Required private
  fields, photos or document checks require individual entry, not Excel.
- [x] Salary Settings > Institution salary defaults: manual or calculated
  DA, TA, HRA and PF for authorized company, Super Admin or HR Admin
  payroll managers. Editing basic pay recalculates suggestions. Saving
  defaults does not recalculate previously saved salaries.
- [x] Typecheck, designer tests, isolated intake acceptance including employee
  edits and masked PAN preservation, and five targeted browser page checks.
- [ ] Pilot review of actual document lists, employee role assignments,
  read-only directories and pay calculations before live payroll.

## Unified Registration Settings

Settings > Registration Settings (online). Migration 223 applied locally.
The existing designer URL serves both Students and Employees. Company users
select the institution. Only authorized registration types appear.

- Company CEO, Company Associate and Super Admin: publish with the relevant
  manage permission. Super Admin is limited to the signed-in institution.
- Campus Admin: review school defaults and save a proposal for an assigned
  campus with manage permission. Choose Applies to > campus. Publishers
  open the same campus marked (draft), review and publish. Drafts are shared
  per scope, not personal. A saved proposal is not a live change.
- Principal and Chairman: review with the corresponding view/manage grant.
  The editor is not needed to enter a student or employee record.
- Applies to controls where rules are saved. Campus for guidance only previews
  student state/board differences. Campus overrides are limited to standard
  field modes; Reset restores inheritance. School required/hidden rules
  cannot be relaxed by campus proposals. Student board rules continue to
  take precedence. Custom definitions are school-wide.
- Employee creation, edits and imports use published rules. Custom answers
  are encrypted. Publication does not retroactively rewrite existing records.
- [x] Local migration and fresh isolated database, repeated migration run.
- [x] Designer at 390/1366 px, scoped drafts, publication conflicts, employee
  answer encryption and re-import comparison, student campus resolution.
- [x] Authenticated campus proposal, denial of foreign-campus changes and
  self-publication, Super Admin publication and employee creation validation.
- [ ] Pilot review of each school's actual HR rules, campus overrides and
  employee workbooks. Verify the Add Staff workflow with real operator roles.

Run npm run test:designer, npm run test:registration, npm run test:intake and
npm run test:intake:acceptance from api.

## MVP-17: Attendance and student leave

Migration 222 applied locally; repeat migration run had no pending work.
Deploy API and shared web assets together; rebuild bundled Android/iOS clients.
No new navigation or permissions. Staff leave remains in HR.

1. Attendance Policy: choose institution-wide or a permitted campus when
   creating a policy. Scope is fixed on edit. Use a unique code per school.
   Check the effective section assignment before rollout: dated section
   mapping, then course policy, then matching campus/institution fallback.
   Campus Admin remains read-only for policy management.
2. Take Attendance: check daily, twice daily and per-period sessions against
   the published timetable, holidays, substitute teacher and class list.
   Optional late threshold uses entered arrival time, not sync time. Cutoff
   is not a hard lock: when auto-absence is enabled, Save proposes absences
   for today's blank marks after cutoff; review and save again to confirm.
   No unattended submission. Times use India time.
3. Parent Attendance > Leave requests: apply, check overlap, cancel pending
   leave. Student Leave Requests: approve/reject. Approval updates unlocked
   registers and totals atomically. Approved leave wins over bulk actions.
   Locked records require separate correction review.
4. Attendance Review: select the recorded session, verify half days, times,
   remarks, reason for edits and CSV. Zero teacher edit hours means corrections
   only after submission. Compliance > Below target compares marked sessions
   with duties through today, including published lesson substitutions.
5. Check the notification feature, parent preference and active linked
   account. Same-day absence and optional late alerts use the shared queue,
   once per pupil/status/day; no student details in push text. Late alerts
   are off by default. Historic submissions do not trigger these alerts.

Automated checks: API typecheck; isolated intake acceptance (campus policy,
duplicate codes, late threshold, replay, scope denial, leave overlap/approval
and morning/afternoon totals); release regression (17,073 handler-role
decisions, 8,681 campus denials, calendar and compliance); nine attendance
page smoke checks; offline register, reconnect and data tests.

Pilot checks still open: school policy sign-off, real teacher/parent devices
with offline saves, conflict review and locked-screen recovery, actual push
delivery/opt-out, and hands-on multi-session review and CSV acceptance.

## MVP-16: Student enrollment and parent access

Migration 221 applied locally and rerun with no pending changes. Adds lookup
indexes only; existing students, admissions and account credentials are unchanged.
Deploy the API and web assets together.

1. Students > Add Student: select the campus, active year and class in Academic.
   A single section is selected automatically. Classes without sections use the
   campus offering directly. Review the board and roll before saving.
2. Students > Allocate class / Change class opens the same Academic step.
   Save there for a same-campus, same-year placement. Use Student Lifecycle
   for transfer or promotion. Reopen stale records. Enrollment changes appear
   in student history; admission numbers are institution-wide and rolls are
   checked within the current class or section and academic year.
3. Students > Edit > Parent Details: verify the parent name and mobile before
   saving. Leave an existing masked number blank to retain it. Matching parent
   profiles can access siblings, so do not enter a shared school contact.
4. Students > Parent access opens User Invitations for that student only.
   Requires student management and invitation access; issuing or revoking
   requires invitation management. Linked families keep their login. For a
   new parent, confirm the masked number and issue a private activation link
   or use a configured delivery channel. No shared password or automatic SMS.
5. Excel preview and confirmation count new placements against available
   seats, including reserved and verified admissions. Review conflicts and
   repeat preview if the saved data or available placements have changed.

Verified: isolated database and browser intake acceptance, scoped parent
selection and invitation, encrypted new parent numbers, sibling visibility
after transfer, duplicate rolls/admission numbers, class-only placements,
capacity, stale edits, TypeScript and the Students/Invitations page audit.
Pending: pilot school review on actual devices and live delivery verification.

## MVP-15A: Employee-owned teacher availability

Migration 220 applied locally. The employee_teaching_windows view exposes
existing active-year draft restrictions by employee and campus without
copying data, changing recurring hours or rewriting publication history.
Deploy the API and web assets together.

1. Staff Management > View Details > Teaching hours is the only editor.
   Choose the assigned campus. Recurring windows, limits and travel time
   belong to that employee and campus, independent of the academic year.
   Staff screen access and timetable.manage are required for the UI.
2. If older draft restrictions exist, review them under the named year in
   that employee's editor. Editing these changes the draft only. Removing
   every restriction for a year leaves the recurring policy in effect.
3. Manage Timetable > Teacher workload shows hours without editing them.
   Save or discard local changes before following View employee hours.
   Substitutions still handles temporary absences and cover. Refresh existing
   timetable tabs, preview and publish separately after changing hours.

Verified locally: isolated database acceptance (retention, stale update
rollback, campus isolation and publication), TypeScript and browser checks
at 390 and 1366 px. Pilot sign-off remains pending.

## MVP-15: Employee management, teaching assignments and workload

Migration 219 applied locally. It adds a view over existing staff assignments;
it does not rewrite employees, issue accounts or publish timetables. Deploy
the API and web assets together after migration.

1. Staff Management > View Details (table or gallery). Check the employee's
   campus and teaching status. For active teachers, use Teaching hours and
   Review workload with timetable management access.
2. Classes & Sections or Campus Management > Sections > Assign Staff.
   Choose the class teacher, coordinator and subject teachers. Each role
   has its own dates and notes. Reopen if a colleague changed the same
   assignment. Multiple legacy entries in one slot require separate review.
3. Manage Timetable > Teacher workload. Check the campus and year, filter
   by teacher or Needs attention only, and compare draft and published weekly
   periods. Subject counts are class totals, not individual teacher totals.
   Save or discard timetable edits before changing assignments or hours.
   Preview again and publish separately. Review is campus-specific; it is
   not a combined payroll, leave or cross-campus workload report.

Verified locally: migration rerun, isolated intake acceptance, TypeScript,
16 timetable tests, browser assignment and workload checks at 390 and 1366 px,
and the four affected pages in the page audit. Pending school acceptance:
compare a shared teacher and a visiting teacher against the actual campus
rotas, confirm role access and sign off before publishing.

## MVP-14: Teacher availability and timetable generation

Local migrations 217 (teacher availability) and 218 (subject period defaults)
applied. Restart the API and reload the web assets together. No published
timetable was changed by either migration.

1. Staff Management > open a teacher > Teaching hours. Managers with
   timetable.manage can save recurring windows per assigned campus without
   opening a timetable. Add multiple weekday/time ranges, optional effective
   dates, preferred time, daily/weekly/back-to-back caps and travel minutes.
   Full-time staff inherit campus hours by default. Visiting staff require
   explicit hours; existing year-specific windows still count. Check each
   campus for shared teachers. A profile change does not republish lessons.
2. Courses > Map Subjects > Period requirements: enter weekly count, daily
   maximum, double periods, room and preferred times. Assign subject teachers
   in Classes & Sections. The generator requires actual sections and active
   subject assignments. Sectionless admissions are unchanged.
3. Manage Academic Calendar: choose working days, closures and first working
   Saturday for alternating dates. Existing calendar overrides take priority.
4. Manage Timetable: set campus hours, breaks and assemblies, room list,
   period times and workload limits. Expand a section for shift times, custom
   bells and subject overrides. Saved targets take priority over course
   defaults; zero skips a subject. Use settings without generating, then Save
   draft, to retain the configuration alone.
5. Preview the schedule. Fill gaps by default or regenerate one section.
   Lock lessons to keep them; dated cover is retained. Review unplaced
   lessons, teacher loads, conflicts and differences before applying the draft.
   Publication is separate. Verify published periods in My Timetable, daily
   dashboard, attendance, homework and dated substitutions.

Verified: isolated intake and migration rehearsal (teacher ownership, role,
campus, stale updates, visiting hours and subject targets); 22 timetable and
dashboard tests; browser preview, profile save and draft at 390/1366 px;
seven route checks across themes; TypeScript. The isolated release run passed
17,073 handler-role decisions and 8,681 campus denial cases, with no missing
protected role pairs. Still required: pilot school
review of actual staffing, family views and offline device recovery.
Generation is a best-effort weekly plan, not a guarantee of full placement.
Manager configuration is online; published offline readers are unchanged.

## MVP-13: Academic configuration review

Implemented in the existing screens. Restart the API and refresh the web app
together. The local migration runner found no pending migrations through 216;
no new schema or backfill was needed.

- Academic Years: verify dates and the current year. Campus Management and
  Classes & Sections respect a scoped year link, then the current active year,
  a single date match or a sole active year. Otherwise choose explicitly.
  Save campus course edits before switching years.
- Courses and Subjects: institution managers review selected subjects in Map
  Subjects. An unsuccessful load cannot clear mappings. The API requires an
  explicit subjectIds array (empty clears all). Campus Admin cannot replace it.
- Campus Management > Edit: review active subject counts, sections and seats
  per enabled course in the selected year. The total is unlimited if any
  section has no limit. Classes without sections use Admissions > Seat limits.
- Classes & Sections and Campus Management share code, name, display name and
  capacity controls. Blank capacity means no limit. Occupancy includes current
  active enrollments and Reserved/Verified requests. Resolve these before
  removing an occupied offering or retiring its section.

Verified: isolated intake acceptance with fresh migrations, enrollment,
campus removal guards, mapping permissions and transfers; guided browser
tests at 390 and 1366 pixels; five academic page checks in Classic/Wow,
Light/Dark; TypeScript check. Pilot sign-off still requires school review of
real offerings and seat counts, manual contrast review and device testing.

## MVP-12J: Campus Management simplification

Migration 216 applied locally (optional district). Restart the API and refresh
Campus Management. Company and Super Admin managers use the same Add/Edit
wizard. Campus Admin retains read-only access to assigned campuses.

- Leave the code blank on Add to generate it. Print labels and document
  prefixes are under Advanced settings. The embedded location picker,
  manual coordinates, staging, boards, sections and Campus setup remain.
- Enter an Indian PIN and choose a suggestion to fill blank location fields.
  Confirm the proposed city and district: the local directory uses a postal
  head office or district as a city suggestion, not an authoritative address.
  No external lookup or automatic GPS selection. For missing PINs enter manually.
- The institution has no independent contact record. When an active onboarding
  campus or MAIN campus exists, its named copy button fills empty address and
  contact fields for other campuses; coordinates are never copied.
- The year picker prefers a valid guided year, then the active current year,
  a unique date match or sole active year. Choose manually when ambiguous.
- Name entry and student/staff Excel import capitalize lowercase word starts
  while retaining remaining case, initials and scripts. No historical rewrite.
- Verified TypeScript, seven unit checks, isolated intake and campus persistence,
  five page routes, and guided Chrome tests at 390 and 1366 px including
  blocked map fallback, copy and PIN selection. School sign-off still pending.

## MVP-12I: Unified onboarding and contextual help

Platform Settings > Institution Management > Add Institution. Company-only,
online. Existing permissions distinguish profile management from provisioning.
Edit retains the existing tabs and board settings.

- All six Add Institution tabs are available in any order. Next and Back do
  not require completed fields. Review links to the first issue per section.
  Save draft or wait for Saved; resume returns to the last saved tab.
- Campus, Employee and Student registration share tab progress and keyboard
  navigation (arrows, Home, End). These forms retain edits while open only;
  save before closing. No personal records are staged in browser storage.

- Create now saves the institution without inviting an administrator. Leave
  the code blank to generate it. Continue for Details, Branding, Campuses,
  Academic structure, Administrator and Review.
- No default boards, classes or sections. Institution type changes suggestions.
  For one campus with no address, classes or administrator entered, specify
  the campus name and year dates to create both without an invitation.
- Encrypted autosave reuses draft ownership and revision checks. Wait for
  Saved before refreshing. Resume setup appears for saved drafts including
  the older four-step format. Upload the logo before leaving. Draft removal
  is transactional with creation.
- Shared help: append GGShell.helpButton(title, description) to a caption
  or heading. Use plain text. Hover, focus or tap to read; Escape or tap
  outside to dismiss. Uses shared theme variables.
- Migration runner current through 215. No schema change needed.
  TypeScript, three unit tests, PostgreSQL rollback checks and browser
  flows at 390 and 1366 px passed. Pilot operator sign-off is still pending.

## MVP-12H: Guided institution and campus setup

Migration 215 applied locally. Restart the API and notifications worker together.
No separate onboarding menu, duplicate editor or automatic change to existing campus access.

1. Company: Platform Settings > Institution Management > Institution readiness >
   Campus setup. The existing school lifecycle and production pilot checks still apply.
2. Super Admin: Settings > My Campuses > Campus setup > Review setup. Progress
   is per active campus. Campus Admin sees assigned campuses and actionable checks
   only. Management requires campus.manage and a company or Super Admin profile.
3. Dashboard shows a next action while setup remains. Today's Work shows assigned
   open tasks with due dates. These controls require online access.
4. Open an existing editor, save, then Return to setup & check progress.
   Check the selected campus and academic year before saving.
5. Manage task assigns an eligible Super Admin or Campus Admin. The notification
   worker checks current access, completion and preferences before queuing
   assignment, due and daily overdue reminders. No student data in alerts.
6. Current year, enabled classes and subject mappings are launch requirements
   where applicable. Teaching staff, section assignments, enrolment, missing
   parent records and timetable are recommendations. Fee plans are optional.
   Sectionless classes need no section assignment. Postpone recommendations
   with a reason and date; only optional items allow an indefinite exemption.
7. Add Campus > Limit sign-in to setup administrators opts a new campus into
   Draft > Start setup > Go live. A live institution and fresh required checks
   are necessary. This gates campus sign-in and public applications, not a
   replacement for the Active switch. Existing and quick-created campuses
   retain normal behavior. Launch is explicit and does not launch siblings.
8. POST /v1/institution/campus-setup validates scope and revisions. Changes
   are audited. Dashboard summaries may reuse aggregates for 30 seconds;
   detailed reviews and launch always recheck. No background browser polling.

Verified locally: TypeScript, isolated intake/launch and role isolation tests,
release suite (17,031 handler decisions, 8,677 campus denials), eight page
routes and guided browser checks at 390 and 1366 px. These checks do not
certify live push delivery, school sign-off or live Razorpay.

## MVP-12G: Family access after a campus transfer

Migration 214 applied locally. Approval updates existing active parent and
student logins in the same transaction as placement and balances. No new
account, password, invitation or SMS is needed. The migration also checks
the latest approved move for students still enrolled at its destination.

- A family profile follows the last child. For siblings at different campuses,
  select the campus in the profile switcher. Only the family role is added;
  teacher and other school profiles stay separate. Existing destination
  profiles are reused. Moved or retired profiles require a fresh sign-in.
- The source role and current student contact must match. No automatic
  activation for new contacts, locked accounts, admin-disabled profiles or
  revoked campus mappings. Institution-wide profiles retain their scope.
- Verified in isolated PostgreSQL via test:intake:acceptance: encrypted contact
  lookup, same-password login, stale session denial, sibling separation and
  reunion, teacher isolation, return transfer and admin deactivation.
  Physical-device profile switching and pilot sign-off remain open.

## MVP-12F: Cross-campus student transfers

Migration 213. Online only, within one institution. People > Student Lifecycle:
select the **source** campus, then Request transfer on an active student.
Choose the receiving campus and give a reason. Campus transfers lists pending
and completed requests for the selected source. The requester can withdraw;
a different Super Admin can reject with a reason or review and approve.

- Requires students.promote plus students.transfer (Campus Admin or Super
  Admin) or students.transfer.approve (Super Admin). Review checks both campuses.
  Dues require fees.plan.manage and credit requires fees.credit.manage.
- Effective immediately on approval. Same academic year, course and compatible
  board only. Choose a class or section with room and a unique roll number.
  Recheck placement, fees and credit at commit. Clear pending payments, refunds,
  concessions, open special collections, library obligations and transport first.
- Student ID, admission number, encrypted answers and current placement follow
  the student. Prior years, attendance, marks and original receipts stay at
  their recording campus. Both campuses receive a placement history event.
  Each outstanding amount becomes a non-reusable bill in the receiving year,
  retaining its due date. Previously accrued charges are included; recurring
  charges and future late rules are not copied. Unused credit moves separately.
- Verified with isolated PostgreSQL and 390 px browser approval: duplicate,
  self-review, cancellation, rejection, stale balance, occupied roll rollback,
  partial payment, credit, ciphertext preservation and replay. Release matrix:
  17,010 endpoint-role decisions, 8,677 campus denial cases, no missing decisions.
- Family access follows MVP-12G. Transfers between institutions and leaving
  certificates are separate workflows. School sign-off pending.

## MVP-12E: Super Admin and Campus Admin

Migration 212 updates the Campus Admin baseline. Refresh the API and sign in
again to reload effective permissions. Platform Settings stays company-only.

- Super Admin: manage the active institution's campuses, years and academic
  defaults with the corresponding grants. Campus Admin: Settings > My Campuses
  and Academic Years are online, read-only views. Shared Courses, Subjects,
  course mappings, class role definitions and attendance policy definitions
  cannot be edited in a Campus Admin session.
- Academics > Classes & Sections: manage sections, capacity, staffing and
  section policy mappings with academics.manage. Manage Timetable and calendar
  use timetable.manage. Campus operations use assigned active campuses only.
- People > Students / Staff: separate students.manage and hr.manage grants
  for registration and imports. A single available campus is preselected.
  A Campus Admin cannot move a student between campuses by editing a profile.
  Use the MVP-12F approval flow for cross-campus changes.
- Verified on isolated PostgreSQL: 16,989 protected endpoint-role decisions
  (809 routes x 21 roles), 8,656 campus denial cases, no missing decisions.
  Includes adding and revoking a second campus, and campus processing of
  school-issued invoices without fee-plan editing. This is not exhaustive
  coverage of every record or field. Browser checks passed at 390 and 1366 px,
  plus 16 page smoke checks and intake acceptance. Pilot sign-off remains open.

## MVP-12D: Courses, subjects and academic structure

Open Academic Structure on an Institution Management or Campus Management row.
Courses & mappings and Subjects use the institution catalog. Sections & staff
and Timetable & workload also carry the selected campus. Existing
school Settings routes, attendance policies and year setup remain available.

- Staff Settings supports Visiting and Part Time. See MVP-15A above for
  the current employee-level editor.
- Existing year restrictions still narrow recurring hours. Leave and
  unavailable time still block scheduling. A weekly period must fit on every
  working occurrence; use dated cover for a one-day visit.
- Uses the existing audited timetable drafts and revisions. Migration runner
  current through 211; no new tables or backfill required.
- Verified: TypeScript, 12 timetable/catalog tests, nine page routes, mocked
  Chrome checks at 390 and 1366 px for scoped links, draft hours and cover.
- Pending: pilot school acceptance and live payment verification remain deferred.

## MVP-12C: Academic Year Management consolidation

Settings > Academic Year Management is online only. Super Admin uses the
signed-in institution (masters.view or masters.manage; changes require
masters.manage). Company users can also open the same editor from Platform
Settings > Institution Management > Academic Years with the institution locked.
Courses, Subjects, Class Sections and institution assignment roles use the
Super Admin's own school without requesting the company institution list.

- Add/edit, status filtering, activation and Set Current retained. Suggested
  dates are editable; existing names, codes and dates load as saved.
- The first active year becomes current. Deactivation selects the latest
  remaining active year, if any. Set up year previews and copies campus data
  without switching years, promoting students or issuing invoices.
- Shared onboarding/manual save path and audited year changes. Migration runner
  current through 211; existing schema and unique current-year index reused.
- Verified: TypeScript, six page routes, mocked Chrome flows at 390 and 1366 px
  including April-March dates and setup preview/confirmation, PostgreSQL rollback
  tests for switching, inactive targets, fallback and cross-school rejection.
- Pending: pilot school acceptance and live payment verification remain deferred.

## MVP-12B: Campus Management consolidation

Settings > Campus Management is a standalone online page for Super Admin and
company roles. Super Admin uses only the signed-in school, with campus.read
for viewing or campus.manage for changes. The company-only Institution Management
screen also links to the same editor. Academic permissions remain separate.

- Campus profiles, contact/map, print settings, board inheritance and explicit
  campus boards can be managed before configuring an academic year.
- Select a year and enable courses. Save course changes before using Manage
  Sections & Staff. Sections remain optional. Edit code, name, display name
  and seat limit in place; occupied seats include current enrollments and
  reserved/verified admissions. A blank limit removes the section cap.
- Profile saves no longer resubmit section names or unchanged course lists.
- Migration runner current through 211; reuses existing board, section and
  admissions tables. No new schema or data backfill required.
- Verified: typecheck, five page routes, browser navigation and edits at 390
  and 1366 px with mock responses, rollback database checks for scope and board
  inheritance, isolated authenticated section save and admissions regression.
- Pending: pilot school acceptance and live gateway checks remain deferred.

## MVP-12A: Institution Management consolidation

Migration 211 backfills known institution types from onboarding jobs only where missing.
Platform Settings > Institution Management is the single company-only, online entry point.

- Add Institution: use Create now or Continue for
  one-click creation, multi-campus configuration, draft resume and invitations.
- Edit: maintain Identity, Branding, Academics, OTP and import activation settings.
- Continue setup / Readiness: review the selected institution's checks, blockers,
  pilot approvals and monitoring in place. Legacy links redirect here.
- Verified locally: TypeScript, five page routes, PostgreSQL onboarding and section
  preservation (rollback), mocked browser flows at 390 and 1366 px for Add/Edit,
  draft resume, quick setup, readiness approval and revocation.
- Pending: school acceptance and live gateway verification remain deferred.

## MVP-11: repeat imports and reconciliation

Migration 210. Students or Staff Management > Import Excel > Preview.
Match by admission number or employee code in the selected institution and
campus. Use the current template. Filter New, Modified, Conflict or Unchanged.
Confirmation imports valid new records plus only individually approved rows.
Filters do not alter selections. Conflicts can be downloaded for correction.

- [x] Identical student and employee uploads skip unchanged rows without invitations.
- [x] Mixed files import valid new rows by default. Review first/last name,
  student roll or employee employment type before opting into each update.
- [x] Mobile, guardian, placement, board, role, category and registration answer
  differences require individual review. Missing rows are never deactivated.
- [x] Recheck preview, reject stale or invalid approvals, record update counts
  and changed field names without saving the workbook in history.
- [x] Isolated database acceptance and mocked browser checks at 390 and 1366 px.
- [ ] School operator reconciliation with the actual roster before launch.

From api: `npm run test:intake:acceptance`, `node scripts/check-reimport.cjs`,
`node --import tsx --test tests/people-import.test.ts` and `npm run typecheck`.

## MVP-10: Excel imports and account activation

Migration 209. Platform Settings > Institution Management > Edit > Account activation after Excel import.
Existing schools default to records only. Authorized managers can choose a delivery
method on each import. Use Students or Staff Management > Import Excel and select
the campus and, where applicable, the board before downloading a fresh template.

- [x] Mixed sectioned and sectionless classes, published form fields, invalid
  row preview, method changes rejected on confirmation and safe retry.
- [x] Sibling grouping, parent and student activation, encrypted student phone,
  one-time link replay rejection, existing account verified for a staff profile.
- [x] Guided and quick setup browser regression at 390 and 1366 px.
- [ ] Pilot roster reconciliation and live SMS delivery with a configured provider.

Run `npm run test:intake:acceptance` and `node scripts/check-guided-onboarding.cjs` from api.

## MVP-09: explicit campus setup

Migrations 207 and 208. Platform Settings > Institution Management > Add Institution. Company roles only,
online. Select the institution type for suggestions, not a starter package.
Open Boards, classes and sections separately for each campus. Nothing is
checked by default. Creation can omit all academics and dates.

- [x] Mobile and desktop guided draft/resume, two campuses and quick setup.
- [x] Class-only offerings, custom section labels, codes, names and optional
  admission limits. No automatically created Section A or subjects.
- [x] Admissions > Public applications: choose a current class if it has no
  active sections, otherwise choose a section. Set optional limits under Seat limits.
- [x] Mixed-campus acceptance test: class-only application, simulated payment,
  offer acceptance, enrollment with no section, occupied seat and fee invoice.
  Adding a section closes the old link to new applicants but preserves tracking.
- [ ] Pilot operator review and live payment verification remain deferred.

Run the MVP-05 checks below and `npm run test:intake:acceptance`.

## MVP-08: published registration forms

Migrations 205 and 206. Super Admin publishes the form in Settings. Use Students > Add
Student for direct entry. For public intake enable Admissions, open the portal
for a current class or section and share its application link. Publishing a form alone
does not open admissions. Schools without a publication retain legacy intake.

- [x] Local rollback test: enquiry, resume, rejection of stale/hidden answers,
  foreign campus denial, document upload, verification, offer acceptance,
  required staff answers, approval and encrypted student record.
- [x] Mobile Chrome with intercepted API responses: public and Add Student
  conditional controls and blank consent.
- [x] Disposable school: activate the Super Admin, log in through the gateway,
  publish a form and save a student in Chrome. Two enabled boards, distinct
  required fields, stale board rejection and preservation of the applicant's
  original board and middle name after portal changes.
- [x] Mobile browser application and checkout, generated PNG converted to JPEG,
  authenticated proof retrieval, staff review, offer acceptance and enrollment.
- [x] Simulated Razorpay network responses: missing route, tampered fee, unpaid
  assessment rejection, reusable checkout, mismatched and unconfirmed captures,
  verified payment, duplicate payment rejection and one original-plan invoice.
- [ ] School acceptance: registrar and finance owner review the pilot school's
  board rules, sample proof, application fee and invoice in an approved test
  environment. Record school, reviewer, date, build and decision here.
- [ ] Provider acceptance: verify checkout, capture and reconciliation with an
  authorized merchant before enabling paid intake. No live money or real student
  documents were used in automated checks.

In api, run `npm run test:intake` with a migrated development database and Chrome.
Run `npm run test:intake:acceptance` with Chrome and PostgreSQL tools (set
`PG_BIN` if needed). It creates and removes its own local PostgreSQL cluster.
Existing multi-board portals need a board selected in Admissions before taking
new applications. Existing tracking links remain valid.

## MVP-07: Student Registration Settings

Settings > Registration Settings > Students, online as Company CEO, Company
Associate or the school's Super Admin with students.manage and Student
Management enabled. Company roles select an active institution; Super Admins
remain scoped to their own school. Unsaved edits require confirmation before
switching. All campuses uses school defaults, not the profile's campus.
Choose a campus to review its state and board rules. The original designer
URL and migration 204 remain in use. No new schema or data conversion.

- Campus fields shows relevant groups first. All fields includes other states.
  Review suggested fields uses the selected campus and board without writing.
  Campus for guidance does not scope edits. Use Applies to for campus
  overrides. Preview the form for each applicable board.
- Choose Required, Optional or Hidden inline. Advanced retains conditions,
  limits, labels and reset. Add field, Save draft, Preview form and Publish
  remain separate. Restricted identifiers cannot be made mandatory.
- [x] Tested inline change, blocked hiding of a controlling field, protected
  identifiers and restoration of saved settings at both browser widths.

- [x] Local database draft, revision conflict, publication and isolation checks.
- [x] Mocked browser sessions at 390 and 1366 pixels: custom field, conditional
  visibility, mandatory input, minimum length, draft reload and publish.
- [ ] Full tenant authorization matrix and pilot school sign-off.
- [x] MVP-08: apply published settings to actual student entry and public applications.

Run `npm run test:designer` in api with a migrated development DB and Chrome.

## MVP-06: student registration catalogue

Settings > Registration Settings > Students > View state guidance (company only)
previews India, Karnataka,
Andhra Pradesh and Telangana. This is a recommended baseline, not a certified
government checklist. Migration 203 adds configuration only; no existing
student data is changed. School editing and application rendering use MVP-07/08.

- [x] Local catalogue, state selection, field filtering and guarded preview at 390 and 1366 pixels.
- [x] Navigation and guided onboarding browser regression checks.
- [ ] Run the isolated tenant matrix with authorized and foreign campuses.
- [ ] Pilot operator: verify state and board circulars for the academic year
  before applying requirements to student entry or admissions.

From api run `npm run test:registration` with a migrated development database and Chrome.

## MVP-05: guided school onboarding

Platform Settings > Institution Management > Add Institution is company-only and online-only.
MVP-12I replaces mode selection with automatic saving in one form.
Use Resume setup with the same company profile and campus.

- [x] Quick and guided setup at 390 and 1366 pixels, using mocked API responses.
- [x] Local PostgreSQL: account, profile, campus and institution isolation, stale
  revision rejection, activation, two-campus starter sections and safe retries.
- [ ] Pilot operator: save, sign in again, resume, verify each campus, issue
  the invitation and check institution readiness before launch.

Migration 202 requires the existing stable STUDENT_PII_SECRET for encrypted
drafts. Do not rotate without migrating saved drafts. Run from api:
`node scripts/check-guided-onboarding.cjs`, `node --import tsx --test tests/onboarding.test.ts`
and `npx tsx scripts/check-onboarding.ts` (development DB only; rolls back).

## MVP-01: automatic school defaults

New schools created through onboarding or manual setup start with core
features automatically. **No subscription or pilot selection is required.**
Migration 201 preserves existing institutions and prior explicit restrictions.
Subscriptions manage billing and capacity, not feature access.

1. Confirm the environment, school code, release and responsible approver.
   Apply migrations through 201 before updating the gateway, regional API,
   workers, web and bundled apps. Keep production data out of QA.
2. Check core workflows with a teacher and parent. Product and campus
   restrictions and RBAC still apply. Use school capability settings to
   enable an approved add-on only where software overrides permit it.
3. Before changing access, sync outstanding work. Refresh devices online;
   disconnected devices cannot observe new restrictions. Review any existing
   scheduled jobs separately. Revoke stale readiness sign-offs.
4. To undo an add-on, restore its previous school setting, refresh online
   and check an unrelated school. Do not change subscription rates.

## MVP-02: engineering audit

Local development and isolated PostgreSQL fixtures, not school acceptance.
TypeScript and UI regression passed. The synthetic page audit passed 111 HTML
routes at 390 and 1366 px in Classic and Wow, light and dark (888 states).
It checks rendering,
not successful submission or real data. The following are the stronger
checks and the gaps that still require acceptance.

| Screens | Automated evidence | Remaining acceptance |
| --- | --- | --- |
| Login, password change, recovery, personal settings | Login, session, logout, dashboard/profile permissions | Real OTP/reset, device unlock and expiry |
| Onboarding, institutions, campuses, subscriptions, roles | Creation defaults, permission matrix, billing independence and cross-school checks | School logo, real invite and admin handover |
| Users, staff, students and imports | Workbook import, linked child and foreign-school denial | Reconcile the actual roster and teacher assignments |
| Academic years, courses, subjects, sections, timetable and calendar | Published schedule, closures, saved weekly periods and holiday screen | Confirm term boundaries and assigned period defaults |
| Dashboard, tasks, navigation | Role-specific shortcuts, mobile and desktop navigation, saved dashboard | Representative school roles and multiple linked children |
| Attendance policy, take, review, corrections, compliance and parent history | Register, approved leave, twice-daily defaults, saved marks and history | Review/correct a submitted register and verify reports on real data |
| Leaves and Student Leave Requests | Queued request, duplicate prevention, replay, campus and child checks | Physical background retry, cancel, approve/reject and register reflection |
| Manage Homework, Homework, detail, analytics | Private offline draft, saved teacher and family feeds, denial and online replacement | Real attachment, publication, class isolation and delivery |
| Manage Circulars, feed, detail and compliance | Audience filtering, archived removal, saved text, online response UI | Publish, poll totals, acknowledgement and reminders |
| Manage Notice Board and board | Publish lifecycle, saved notice and queued acknowledgement | Check media and expiry on physical devices |
| Notifications, preferences and Sync Center | Policy checks, permissions, queue review and conflict UI | Device delivery, lock screen, deep link and unread count |

Bundled browser checks: Take Attendance, parent Attendance, Manage Homework,
Homework, Timetable, Notice Board, Academic Calendar, requester Leaves and
Circulars opened with simulated saved records and cleared on access denial.
Run `node scripts/check-offline-screens.mjs` from `api`. This is not a
native background execution or biometric test.

## MVP-03: simpler daily workflows

No migration beyond 201 or subscription change is required. The local
migration runner completed with nothing pending. Deploy the API and web
changes together and rebuild the bundled mobile apps before device checks.

- Navigation: skip single-child submenus. Parent and student menus use
  attendance history and requester Leaves, not staff review tools.
- Dashboard: prioritize teaching, family and leadership tasks. School and
  personal layouts still take precedence within current permissions. Pinned
  pages do not repeat quick actions. Done and Snooze follow separate permissions.
- Attendance and Homework: show a fixed course or section as text, keep
  multiple choices editable and retain the selected value. Check both
  manual and scheduled classes. Publishing audiences remain selectable.
- Sync Center: review pending work and conflicts first. Expand saved copies
  to check expiry. Troubleshooting and voluntary diagnostics remain available.

From `api`, run `node --import tsx --test tests/dashboard-defaults.test.ts tests/dashboard-sync.test.ts`,
`node scripts/check-navigation.cjs`, `npm run test:ui` and `npm run test:pages`.
These checks use test data. Leave both MVP-03 gates below open until the
school verifies the actual role assignments, offline navigation, touch,
keyboard and enlarged text on pilot devices.

## MVP-04: teacher and parent recovery

**Xiaomi update passed; workflow acceptance pending.** ADB installed the
update in place with `install -r`. The package UID and existing offline
database filename were unchanged. No uninstall or data clearing was used.
This checks file retention, not decryption, record contents or sync.
Installed debug APK (not a release build):
SHA-256 `443900df79a2e7d868df61215ec7d310cd13eac3e57e33d20e081f08e728f4ae`.
All 261 bundled web assets and their integrity manifest matched the build inputs.

Xiaomi: teacher login, empty upload queue and 51 students online verified.
The existing API rejected the Circulars download field (400). A temporary
current API returned 200 and saved the teacher roster, editor, timetable,
notices and circulars. Restart the original API with current code before
further testing. Parent, cold offline start and real writes remain unverified.

The Xiaomi provisioned 51 students through 31 May 2027, today's register
and seven upcoming day plans. A second check sent one section revision
and returned zero changed sections. The offline register correctly blocked
resubmission of the already recorded session. No marks were changed.
The first build intermittently failed navigation during an outage. A second
in-place update added bounded local read retries without retrying writes.
With the final build and only the Xiaomi API tunnel removed, Manage Homework
(editor), Notice Board, Circulars, Timetable, Academic Calendar (empty) and
Take Attendance (already marked) opened with 23 teacher menu links. The
dashboard was visible and API readiness returned 200 after tunnel restoration.
This was not airplane mode. No school records were submitted during the run.
The simulated new-day test queues today's attendance with today's leave,
ignoring yesterday's completed session. Keep MVP-04 open for real next-day
marking, server reconciliation, parent and iOS device acceptance.

The active school's saved feeds are bounded snapshots, not complete history.
Revalidate the login grant independently of the school year. Secondary school
summaries, attachments and pending work have shorter limits. Missing date plans
are read-only. School administration and payments still require connectivity.

Browser fixtures exercised saved navigation, attendance with approved leave,
private homework drafts, family feeds, duplicate leave prevention, notice
acknowledgement and access denial. The reconnect test covers a notice replay
before reload and a leave submission returning 503, retaining its request ID,
then succeeding on reconnect without another submission after confirmation.
These are simulated responses, not proof of database commits or Android retries.
Repeat from `api`:

```sh
node scripts/check-android-assets.mjs ../android/app/build/outputs/apk/debug/app-debug.apk
node --import tsx --test tests/offline-data.test.ts tests/dashboard-sync.test.ts
node scripts/check-offline-screens.mjs
```

### Physical device runbook

Use a test school with a linked teacher, parent and child, not live records.
Record pending counts before and after the in-place update. Use `adb -s SERIAL install -r`
with the APK above. Stop on signature or version errors; never uninstall or clear
data. Use `adb -s SERIAL reverse tcp:3000 tcp:3000` for the local API.

1. Teacher online: verify assigned roster, timetable and attendance period.
   Publish a test assignment to the test class and check it from the parent
   account later. Confirm an unrelated section cannot see it.
2. Teacher offline: test cold unlock, dashboard, roster, approved leave,
   attendance save and a separate private homework draft. Check pending counts
   after restart. Restore connectivity while locked. Confirm one register and
   one private draft server-side before reopening. Do not switch with unsynced work.
3. Parent online: confirm the correct child's assignment, attendance, notices,
   timetable, holidays and circulars. Verify sibling and school separation.
4. Parent offline: repeat cold unlock and saved reads, acknowledge a notice,
   request leave and reject overlapping dates. Reconnect while locked. Verify
   one request and acknowledgement, teacher review and parent status after approval.
5. Test API outage separately using `adb -s SERIAL reverse --remove tcp:3000`
   only for the test tunnel, then restore it. Airplane mode disconnects wireless
   ADB; re-establish the tunnel before timing recovery. Record retry latency,
   conflicts, expiry and revocation separately. Do not count manual retries as automatic.

## Scope and acceptance

Use a fresh copy of this checklist per school and release. Check only after
observing the result. Attach anonymized QA references, not student data,
phone numbers, passwords or tokens. A blank result is unverified.

School code: ___ | Environment: ___ | Release/builds: ___ | Owner: ___ | Date: ___

| Gate | Screens and required result | Evidence |
| --- | --- | --- |
| [ ] MVP-01 | Create a new school without a subscription; verify core access, a disabled add-on and isolation | |
| [ ] MVP-02 | Login, first password change, recovery, logout and profile: correct school, campus, role and child | |
| [ ] MVP-02 | Onboarding, institution, campuses, branding, academic years and access: company sets up one school; no cross-school reads | |
| [ ] MVP-02 | Staff, students, users, invitations and imports: sample data, duplicate rejection, parent links, teacher assignments | |
| [ ] MVP-02 | Courses, subjects, class sections, timetable and calendar: publish, verify teacher and family views, holiday handling | |
| [ ] MVP-02 | Attendance policy, take, review, corrections, reports and compliance: daily, twice daily and per period, no duplicate roster rows | |
| [ ] MVP-02 | Parent attendance and student leaves: request, reject overlap, cancel, approve, reject and show approved leave in register | |
| [ ] MVP-02 | Manage Homework, feed, detail and analytics: teacher saves, publishes with attachment; only linked families see it | |
| [ ] MVP-02 | Manage Circulars, feed, detail and compliance: target audience, acknowledge, poll, verify responses | |
| [ ] MVP-02 | Manage Notice Board and board: publish, edit, expire and check campus targeting | |
| [ ] MVP-03 | Dashboard, tasks, shortcuts and menus: appropriate role, no empty groups, no irrelevant filters or technical messages | |
| [ ] MVP-03 | Phone, tablet and desktop: Classic/Wow, Light/Dark, keyboard, touch, text scaling and contrast | |
| [ ] MVP-04 | Each mobile platform: online provisioning, terminate app, airplane mode, cold start, biometric/PIN unlock, cancel, expired grant, online revocation | |
| [ ] MVP-04 | Saved dashboard, assigned students, homework, attendance history, notices, circulars, timetable and holidays load without network | |
| [ ] MVP-04 | Mark attendance, draft homework and request leave offline; interrupt, restart, reconnect, reconcile conflicts and confirm one server record each | |
| [ ] MVP-04 | Linked schools and siblings: separate saved records, no wrong-school submissions, no discarded pending work | |
| [ ] MVP-05 | Notifications and preferences: targeted push and inbox, lock screen, open correct item, clear badge, no duplicates | |
| [ ] MVP-06 | Test direct URLs and APIs, foreign campus/school, revoked links, private files, disabled modules, backup restore and load | |
| [ ] MVP-07 | Staging rehearsal: school data reconciliation, signed builds, staff training, support contact and rollback owner | |
| [ ] MVP-08 | School and QA sign-off in Readiness, monitored launch and review at 15 min, 1 h, 24 h and 72 h | |

### Role checks

- [ ] Parent: own children only; homework, attendance, leaves, circulars, notices, calendar and timetable.
- [ ] Student: own published records only, no teacher or administrative actions.
- [ ] Teacher: assigned classes, correct date/period defaults, marking, homework and authorized approvals.
- [ ] Principal/admin: compliance, monitoring, reports, setup and school-scoped management.
- [ ] Company: onboarding, subscriptions, feature controls, routing and monitoring; no pilot bypass.
- [ ] Other staff: only assigned duties and personal tools; no finance, unrelated reminders or empty menus.

### Known limits and defects

First login, account changes and expired offline grants require connectivity.
Returning users unlock using device authentication within the school policy
(1–7 days); individual records can expire sooner. Linked secondary schools
have read-only Homework and Attendance summaries. Do not promise all
attachments, immediate remote revocation or guaranteed background delivery.
Leave creation queues for up to eight hours; cancellation and review require
connectivity. Saved Circulars include 20 recent messages (up to 3,800 characters
each); see MVP-25 for supported offline actions. Verify physical recovery before signing off.

| ID | Screen / symptom | Severity | Owner | Reproduction / QA ticket | Retest result |
| --- | --- | --- | --- | --- | --- |
| MVP-001 | Previously reported Homework requesting connectivity | P0 | Mobile QA | Cold start after provisioning as assigned teacher | Pending physical retest |

### Release criteria

No unresolved critical issues, cross-school exposure, duplicate transactions
or lost offline work. Target typical bulk attendance under 30 seconds,
homework creation under 60 seconds, startup under 3 seconds, API p95 under
2 seconds and 95% push delivery within 60 seconds on normal connectivity.
During rollout track crash-free sessions above 99.5%, daily teacher adoption
above 90% and weekly parent adoption above 75%. Record sample sizes.

From `api`, run `npm run typecheck`, `npm run test:release`, `npm run test:ui`
and `npm run test:pages`. Record CI links and real-device results separately.
See [pilot runbook](specs/modules/instituion_onboarding/pilot.md).

## Deferred releases

1.1 fees and payments; 1.2 exams and report cards; 1.3 direct messaging
and events; 1.4 staff attendance, HR and payroll; 1.5 transport; 1.6
admissions; 1.7 library; 1.8 inventory and procurement; 1.9 accounting;
2.x hostel, health, security, LMS, AI and advanced analytics. Alumni,
fundraising, governance and other add-ons remain outside the pilot.
