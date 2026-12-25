# Institution Onboarding API Contracts

Base:
`/v1/onboarding`

## MVP-05: online company setup

Authenticated operations require company onboarding grants and enabled features.
Draft ownership is bound to the active institution, campus, account and profile.

- GET /drafts?page=1: up to ten summaries and a more flag.
- GET /drafts/:id: resume a private draft including step (0-3) and revision.
- POST /drafts: partial school fields, requestId, step and revision (0 for new).
  Returns the new revision. No school, account or invitation is created.
- POST /jobs/create: existing quick setup fields plus optional campuses (0-49
  additional entries with campusName, address, city, state, pin). For a saved
  draft include its requestId and latest revision. A stale or inaccessible draft
  returns 409. Creation consumes the draft atomically. Retry with the same ID
  to retrieve job status without issuing another invitation.

Each campus starts with the same year and template. Only the main campus is
required. Activation grants the first Super Admin access to all active campuses
of that school. Readiness and launch remain separate.

## Existing institution wizard integration

POST /v1/institution/institutions/upsert accepts optional initialSetup on creation only:
campusName, campusCode, yearCode, startDate and endDate (ISO dates). Requires a company
profile with both institution.manage and campus.manage. The school, board selections,
campus, current year and setup audit commit together. GET /v1/institution/institutions
returns canCreateInitialSetup and, for authorized operators, per-school setupChecks
(campus, academicYear, admin). These are prerequisites, not final readiness certification.
## Deployment and verification

Apply migrations 083, 084 and 085 in sequence to the shared database before deploying the API
after the earlier schema prerequisites. Restart the API and sign in again. Company
operators use Platform Settings > Onboard Institution. Use HTTPS for sharing links.
Run node --import tsx scripts/check-onboarding.ts from api against a development
database with at least one profile for a rollback-only integration test.

## Institution lifecycle (implemented)

GET /schools?search=&page=1 returns 20 institutions per page. GET /schools/{institutionId}/readiness
returns computed checks, score, allowed actions and version. Both require company onboarding access.
POST to the same readiness URL accepts {action, version} with onboarding.lifecycle.manage
(CEO by default). The API locks the school and refreshes checks before transition.
The older wizard creates DRAFT (START to ONBOARDING), one-click creates ONBOARDING.
REVIEW records manual confirmation of feature configuration. READY is derived, not persisted.
LAUNCH requires an active institution, campus, current year, administrator (including activation
for invited schools), class/section, subject, feature review and configured routing. The score
also counts optional branding, teacher and student/parent checks. It is not a server health probe.
LIVE may SUSPEND, then RESUME (restore previous live access) or ARCHIVE (terminal).
Company-linked schools are protected. Existing institutions default to LIVE. Inactive schools
are not sign-in eligible. Suspension revokes sessions scoped to that institution.
GET /jobs?job={jobId} filters invitation history.

## Templates

One-click school onboarding uses the central gateway and Bearer authentication.
GET /templates returns starter templates, selectable boards and setup permissions.
POST /jobs/create accepts a requestId UUID, school identity, address, template,
optional board and logo, year dates and administrator name/mobile. The bounded
starter pack runs in one transaction. Replaying the same request returns the
existing result without repeating provisioning or exposing the invitation.
GET /jobs?page=1 lists ten recent results per page. POST /jobs/:id/invitation
rotates an unclaimed link. POST /activate consumes the link, matching mobile and
existing password or new password. Never log activation credentials.

### GET /templates
List available onboarding templates.

### GET /templates/{id}
Get onboarding template detail.

### POST /templates/upsert
Create or update onboarding template.

### PATCH /templates/{id}/status
Activate/deactivate template.

---

## Drafts

### GET /drafts
List onboarding drafts.

### GET /drafts/{id}
Get onboarding draft detail.

### POST /drafts/upsert
Create or update onboarding draft.

---

## Provisioning Jobs

### POST /jobs/create
Create onboarding job and start provisioning.

### GET /jobs
List onboarding jobs.

### GET /jobs/{id}
Get onboarding job summary.

### GET /jobs/{id}/steps
Get onboarding step details.

### POST /jobs/{id}/retry
Retry failed step(s) or resume job.

### POST /jobs/{id}/rollback
Initiate rollback where allowed.

---

## Readiness

### GET /jobs/{id}/readiness
Get readiness checklist for onboarding job.

---

## Clone

### POST /clone/create
Create onboarding job from existing institution/template blueprint.

---

## Outputs

### GET /jobs/{id}/outputs
Get created entity references and outputs.

---

## Preview

### POST /preview
Preview provisioning summary before execution.

Returns:
- steps to be executed
- modules to be enabled
- admin accounts to be created
- warnings
