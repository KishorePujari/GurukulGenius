# Platform Settings — API Contracts

GET/PUT /v1/monitoring/releases: company capability.software.manage;
PUT requires expected version, platform, appId, institutionId or null,
minimum/latest positive build integers, percent, storeId (iOS only),
enabled, availability confirmation and change reason. GET /auth/me/bootstrap
accepts X-GG-App: platform:appId:build. Required update returns 426 with
update, no context; optional update accompanies normal bootstrap.

Bootstrap recovery entries contain device predicates and an opaque round
UUID only. Opt-in POST /sync-telemetry/device can echo recoveryId. Only
server-verified current round reports contribute to the recovery decision.
Company monitoring reports aggregate recovery state inside exclusions.

Company GET /v1/monitoring includes rollout.risk and rollout.exclusions.
Authenticated bootstrap translates applicable exclusions to existing
disabled conditions only. No risk counts or school IDs go to devices.

PUT /v1/monitoring/compatibility accepts automatic:true with rules to
authorize the next staged increase, or stop:true with version and reason
instead of rules. Stale changes conflict. Bootstrap compatibility may
identify a monitored feature. Opt-in diagnostics may include outcome
{feature,success:boolean}; only server-matched exposures count.

Optional integer revision on mobile diagnostic reports identifies the
applied bootstrap version. Missing or stale revisions cannot trigger rollback.
Company monitoring returns rollout status, version, feature, counts and
last check. No reporting profile keys leave monitoring storage.

GET /v1/monitoring/compatibility: company-only policy, schools and recent
versions. PUT same endpoint with {version,reason,rules} or
{version,reason,restore}. Stale edits return 409. GET /v1/auth/me/bootstrap
includes only applicable restrictions for the signed-in profile and school;
device conditions are evaluated locally, independent of diagnostics consent.

## Subscriptions
POST /v1/licenses/list takes search and page. POST /v1/licenses/save takes institutionId,
plan, trial, expiry, studentLimit, campusLimit and version. Company-only licenses.manage.
See docs/invitations-and-licensing.md for scope, rollout and capacity policy.

## Institution/Campus base
Base: `/v1/institution`

### Endpoints
- `GET /`
- `GET /institutions`
- `POST /institutions/upsert`
- `POST /institutions/logo/upload`
- `PATCH /institutions/status`
- `GET /campuses`
- `POST /campuses/upsert`
- `PATCH /campuses/status`
- `GET /campuses/course-structure`
- `GET /academic-years`
- `POST /academic-years/upsert`
- `POST /academic-years/set-current`

## Class assignment roles (software)
Base: `/v1/academics`
- `GET /section-assignment-roles/software`
- `POST /section-assignment-roles/software/upsert`

## Capability controls
Base: `/v1/security` (current) and `/v1/software-capabilities` (target)
- `GET /capabilities`
- `PUT /capabilities/software`
- `PUT /capabilities/institution`
- `GET /rbac/matrix`
- `PUT /rbac/role-permission`
- `PUT /rbac/role-permission/reset`
- `GET /users/overrides`
- `PUT /users/overrides`

## RBAC notes
- Company roles are primary operators for platform-level setup.
### Routing

GET /v1/routing/context returns active profile and institution, never internal addresses.
GET /v1/routing/registry lists approved codes, registered destinations and school assignments.
PUT /v1/routing/servers accepts code, region, enabled. PUT /v1/routing/assignments accepts
institutionId, code and expected version (zero if unassigned). Use Bearer authentication.
Registry operations require company role and capability.software.manage.
