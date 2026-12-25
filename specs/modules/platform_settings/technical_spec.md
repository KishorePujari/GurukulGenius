# Platform Settings Module — Technical Spec

## Phase 54: mobile release policies

Apply 160 centrally. Company software managers publish versioned policies
per platform, package/bundle ID and optional institution. No policy by
default. A global minimum is a floor; a school can raise it. The school
offer overrides the global offer. Below minimum always require the store
update; otherwise target a stable percentage of profiles below latest.
Require confirmation that the build is already available before publishing.
Release offers do not distribute binaries or modify store eligibility.
Only the authenticated active school is used. Client metadata is a UX
compatibility hint, never authentication or attestation. Web, untagged
legacy clients and offline work are unaffected. Verify isolation, stale
writes, disable, store links and optional versus mandatory thresholds.

## Phase 53: excluded cohort recovery

Apply 159 to monitoring storage after 157. Central state lives inside the
existing revision-locked exclusions JSON. Only current staged exclusions
qualify. Use a new random round ID for each transition; match reports to
the revision, school, device family, exact build and server-assigned bucket.
Never use old outcomes or unreported devices as proof of recovery.

After one hour require 10 recent clean health reports. Reopen stable
nested buckets at 10/25/50/100% of excluded profiles. Require 5 distinct
successful profiles per round, fresh evidence and 30 continuous minutes
before each increase or removal. Global rules need two schools. A failed
trial, serious issue or two-hour timeout closes the cohort. Two failed
trials require review. Operator stop, expiry and rollback take precedence;
no recovery past the 24-hour revision window. Other rules remain binding.

## Phase 52: predictive rollout risk

Apply 158 centrally. Use the existing opt-in matched reports, not additional
device identifiers. Forecast failures per 100 similar reporting profiles
from recent explicit outcomes; show the Wilson 95% upper estimate to
communicate uncertainty. Below 20 outcomes withhold the overall projection.
This is a statistical extrapolation, not a guarantee or causal inference.

Detect outliers separately by platform, maker, OS and build. At least 10
outcomes, 5 failed profiles and 20% failures are required for exclusion.
Global exclusions require failures at two schools. Only staged increases
may exclude, only within the newly enabled cohort of that revision.
Persist the bounded exclusion set with the check and system audit under
the publication lock. Hold promotion until recovery or operator review. A replacement
revision or rollback supersedes the set. Preserve Phase 50 rollback evidence.
Test small samples, school scope, outliers masked by aggregate success,
repeated checks, exact version matching and restoration.

## Phase 51: staged increases

Apply 156 centrally and 157 to monitoring after 154/155. Company operators
explicitly opt in when increasing one existing Android or iOS restriction
to the next rung (10,25,50,75,100). Diagnostics cannot self-monitor.
The signed Staged: revision authorizes only this progression. A stop
is permanent for that revision and leaves rollback running. Any replacement
policy, restore, expiry or reversal ends the plan. Never auto-resume.

Every 30 seconds the central worker evaluates the Phase 50 matched sample.
Require >=20 profiles with explicit outcomes, >=98% successful profiles,
>=98% without current serious health issues, two reporting schools for
global rules, and a successful report within 10 minutes. Require 30 minutes
continuous qualification (reset on gaps >90s). Count one outcome per
profile per revision, failures sticky. No outcome is not success. Advance
one rung under the publication lock, audit, start a fresh observation.
Watch the final 100% stage for rollback too. No automatic changes to RBAC.

## Phase 50: rollout guard

1. Apply 154_rollout_guard.sql centrally and 155_rollout_samples.sql on
   monitoring storage (both on a shared DB). Update all producers first.
2. The server matches opt-in mobile reports to a verified revision and the
   previous policy. Only one increased percentage, unchanged audience and
   otherwise identical rules qualify. Skip web-only changes, diagnostics
   (no reliable baseline when disabled), pauses and restores.
3. A central monitor compares newly enabled profiles on matching device
   family, OS and build with their preceding revision within 24h before
   publication. Watch 24h, using reports from the last hour. Count only
   newly appearing serious issues, not missing permissions. Require 20
   comparable profiles, 5 failures, 20% affected for 120s without gaps
   over 90s. Global rules require failures in two schools.
4. Lock and recheck latest revision before atomically appending the signed
   predecessor as a new revision, recording aggregate evidence and a
   system audit. No automatic retry of the rollout or reversal of a pause.
   Existing incident dispatch alerts operations. No report is proof of cause.

## Phase 49: compatibility policy

Apply 153_compatibility.sql centrally. Platform Health controls a versioned
allowlist of runtime restrictions, never scripts, URLs, arbitrary OS settings
or new permissions. A company operator with capability.software.manage
publishes a complete policy with a reason and expected version. Server-side
HMAC protects stored revisions. Keep COMPATIBILITY_SIGNING_SECRET (32+ chars)
stable across gateway replicas; otherwise a separate key is derived from
JWT_ACCESS_SECRET. Rotate only with a planned re-signing of stored policies.
Use HTTPS for the authenticated bootstrap response; no client disk policy.
Server caches the verified revision for 15 seconds. Reverting publishes a new
revision; empty rules restore defaults. Zero percent is off. Restricting a
cohort never enables a disabled module. Most restrictive matching rule wins.

Deploy the central migration and gateway first, then the web assets and one
compatible Android/iOS release. Test a single school at 0%, then raise to
10%, 25% and 100% while reviewing Platform Health. Cohorts are stable per
school, profile and feature, not per handset. Restore a prior revision with
a reason to roll back. Never put personal information in reasons.

Client restrictions refresh on authenticated bootstrap, not by push.
Maker and OS filters are local. All-platform pauses also gate new requests
centrally; existing streams expire normally. Native GPS pauses do not block
stop requests or manual foreground sharing. Row sync falls back to full reads,
live transport to periodic updates. The policy cannot change authentication,
offline queues, retention, or grant a disabled module. New behaviors outside
the five supported switches still need code releases.

## Backend routes
- `institution.ts`
- `masters.ts` (shared catalog dependencies)
- `academics.ts` (for class assignment role structures)
- `security.ts` (software capability + institution override controls)

## Data dependencies
- Institution and campus profile tables (migration series around 009/010+).
- Capability and module permission catalogs.

## Access (locked product requirement)
- Platform Settings and every current or future descendant, including Master Data,
  require an active COMPANY_CEO or COMPANY_ASSOCIATE profile and a live server session.
  Existing per-action permissions, school scope and audit requirements still apply.
- School admins, secondary company roles, demo sessions and permission overrides
  cannot grant access. Apply the same rule to menus, search, shortcuts and direct URLs.
- Never restore these screens from saved navigation, cache platform data for offline
  use, or queue settings changes. On disconnection block the form; on reconnection
  verify access again before rendering. Do not replay a failed write.
- School workflows may still read their authorized, scoped reference data
  (e.g. campus and academic-year choices). This never grants platform administration.
- Regression coverage: api/scripts/check-navigation.cjs and api/tests/routing.test.ts.

## Central tenant routing (3A/3B)

Use the central gateway model in deployment_routing_strategy.md. Central auth, control plane,
callbacks, health and static assets stay central. For each domain request resolve the current
session profile, authorize any explicit school, then look up its server. A profile switch or
assignment change takes effect on the next request. Workers share the same PostgreSQL and
uploads in this phase. No data migration, automatic failover or independent databases.

Store deployment-approved server codes and regions in routing_servers, and one versioned
institution_routes row per assigned school. Missing assignments use LOCAL. Never fall back
on a failed remote request. Only company operators with capability.software.manage may
change assignments. Audit every change transactionally. Verify with two schools, conflicting
credentials, stale assignments, blocked targets and unavailable workers.
