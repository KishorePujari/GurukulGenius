# Gurukul Genius MVP 1.0

**Decision: not yet approved for launch.** MVP-01 freezes scope. It is not a
school acceptance, deployment, billing change or mobile release. No new modules
until MVP-08 unless the pilot owner records a launch blocker here.

## MVP-01: configure one school

1. Apply `cd api && npx tsx scripts/migrate.ts` to the intended environment.
   Deploy the matching gateway, regional API, workers, web and mobile builds.
   Never share pilot credentials, uploads or database with production.
2. Confirm school code, environment, release, enrolled devices and named
   approver. Record existing settings, synchronize outstanding work and
   check there are no active payments, scheduled collections or outstanding
   third-party commitments. Feature restrictions do not cancel existing jobs.
3. As a company operator with `licenses.manage`, open **Subscriptions**,
   find the school by code and edit its subscription. Set **Feature access**
   to **Pilot MVP 1.0**. Preserve the commercial name, type, limits and
   expiry. For a new school enter the approved contract details. Save.
   **Saving pauses automatic billing.** Review rates before re-enabling it;
   trials must remain unbilled.
4. Confirm the pilot label, refresh online on each device, check the active
   school and validate each role below. Offline devices cannot discover a
   changed policy until reconnecting. Revoke stale readiness sign-offs.
5. Rollback: sync pending work, restore **Standard school settings**, save,
   review billing and refresh online. Existing school flags and RBAC still
   apply. Check a control school before and after. Never drop tables to undo
   a plan. Record the subscription audit event and QA reference.

The authoritative allowlist is [migration 199](api/sql/migrations/199_pilot_mvp_v1.sql).
New or missing capability mappings are off for pilots. Allowed features still
require product, school, campus, role and user access. No plan is assigned by
default. Keep internal QA on standard settings. V1 is frozen; ship additions
as a reviewed new plan, not by changing every pilot in place.

## Scope and acceptance

Use a fresh copy of this checklist per school and release. Check only after
observing the result. Attach anonymized QA references, not student data,
phone numbers, passwords or tokens. A blank result is unverified.

School code: ___ | Environment: ___ | Release/builds: ___ | Owner: ___ | Date: ___

| Gate | Screens and required result | Evidence |
| --- | --- | --- |
| [ ] MVP-01 | Subscriptions: company only; activate, preserve limits, verify unrelated school, rollback and reapply | |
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
Verify offline leave submission and circular availability before signing off.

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
