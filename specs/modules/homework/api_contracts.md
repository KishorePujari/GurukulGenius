# Homework API Contracts

## MVP-29B: queued teacher publication

POST /v1/sync-telemetry/workflows uses the existing owner and workspace
envelope. Send one publishWork item with a stable requestId and recorded time.
assignment uses the creation fields, optional publishAt (UTC), nullable dueAt,
and either recipients or up to 20 additional sections in the same course,
campus and year. attachments is optional: up to eight objects with fileName,
fileDataUrl (canonical base64) and optional fileType, 8 MiB combined.
Do not send external URLs, upload tickets, storage keys or edit identifiers.
Authorization, file checks, school approval and scheduling apply at replay.
The receipt, homework copies and attachment links commit together. A receipt
confirms acceptance, not approval or release to students. A missed publishAt
requires review; never silently change the publication time.

## Phase 107: mobile school workspaces

POST /v1/sync-telemetry/school with bearer, institutionId, profileId and known
row revisions. Resolve a linked profile from the current account, route to
its institution, then recheck role, feature, campus and assignment/ward scope.
This projection cannot select a server profile or authorize any write.
Return ordered keys and changed text rows grouped by learner or teacher campus.
Only recent published assignments and authorized attendance are eligible.
Native clients replace membership, discard denied copies, and expire reads
within eight hours. No credentials or role grants in downloaded rows.

Mobile saved previews use POST /v1/sync-telemetry/download with homework
revisions and one verified linked ward. See the Phase 88 offline strategy.
These read-only text previews never submit work or update read receipts.

Base:
`/v1/homework`

## Homework
- POST /homework/workflow (authenticated, no-store): institutionId plus action. Use editor with campusId, sectionId and date for defaults, workload and audience. Use settings for institution policy. Submit and review require campusId, homeworkId, studentId and the latest attempt UUID (null for the first attempt).
- Upsert supports revision, publishAt, sections, recipients, group and mode (PRACTICE, CLASSROOM or online TEXT, FILE, BOTH, ANY). Use a new copy to change audience or mode after release.
- dueAt is optional and nullable. Omit or set null for no deadline. Calendar, analytics and range filters fall back to assigned_at in school time. No submission or evaluation for PRACTICE.
- POST /homework/workflow with action close, institutionId, campusId, homeworkId and revision closes a published assignment without changing its contents. Requires management scope; teachers can close only their own.
- GET /homework
- POST /homework/upsert
- GET /homework/{id}
- GET /homework/lookups

UI rule:
- if one institution is accessible, client auto-selects and hides institution selector for institution-scoped filters
- manage UI route: `/manage_homework`
- parent feed UI route: `/homework_parent`
- calendar UI route: `/homework_calendar`
- analytics UI route: `/homework_analytics`

Role-scope behavior:
- parent/student calls are ward-scoped automatically
- parent/student receives only `PUBLISHED` / `CLOSED` homework
- optional query `studentId` allowed only for linked ward IDs
- for non-parent roles:
  - campus filter allowed only when role/campus scope permits
  - class/course and section filtering must be scoped to selected campus/institution

Create/Update payload highlights:
- `contentLanguageCode` (required logically; backend default `en-IN`)
- `secondaryLanguageCode` (optional)
- `title`, `description` (unicode text)
- `status` is set by UI action in modal:
  - Save Draft => `DRAFT`
  - Publish => `PUBLISHED` (new) / publish transition on existing editable records
- no direct status dropdown in modal UI

---

## Submission
- POST /homework/{id}/submit
- GET /homework/{id}/submissions

`POST /homework/{id}/submit` payload (proposed):
- `token`
- `institutionId` (optional for company scope)
- `studentId` (optional; must be linked ward for parent/student users)
- `submissionType` (`FILE` | `TEXT` | `BOTH`)
- `textAnswer` (required for TEXT/BOTH)
- `submissionFile*` metadata or `fileDataUrl` for inline upload

Response highlights:
- `submissionId`
- `attemptNumber`
- `isLate`
- `status`

---

## Evaluation
- POST /submission/{id}/evaluate
- GET /submission/{id}

`POST /submission/{id}/evaluate` payload (proposed):
- `token`
- `institutionId` (optional for company scope)
- `marksObtained`
- `feedbackText`
- `feedbackAudioUrl` (optional)
- `statusOverride` (optional: `EVALUATED` / `REJECTED`)

Response highlights:
- `evaluationId`
- `evaluatedAt`
- `evaluatedBy`
- `submissionStatus`

---

## Attachments
- POST /homework/{id}/attachments
  - supports URL/file-key metadata and base64 `fileDataUrl` upload flow
- GET /homework/{id}
  - returns attachment list

---

## Calendar
- GET /homework/calendar

---

## Analytics
- GET /homework/analytics

---

## Read Tracking
- GET /homework/{id}
  - includes `readSummary` and recent `readLog`
- GET /homework/{id}/read-log

---

## Error Contract (all homework endpoints)
- `{ ok:false, error:string }` mandatory
- optional validation payload:
  - `errors: [{ field, message }]`
- auth/permission error mapping:
  - 401 token/session
  - 403 role/tenant restriction
  - 400 validation/business rule
