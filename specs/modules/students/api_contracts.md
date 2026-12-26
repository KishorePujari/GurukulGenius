# Students Module API Contracts

## Excel import (implemented)

Use Import Excel on Students. POST JSON to /v1/people-import/{options,template,preview,confirm,history}
with Bearer authentication, kind "students", institutionId and campusId (except options).
Requires students.manage and STUDENT_MANAGEMENT. Staff uses kind "staff" and its own gates.
Preview accepts base64 file. Confirmation resubmits the file and jobId within 15 minutes.
Valid previews save a fingerprint, not workbook contents. History lists the last five completed imports.
Use the current year and class. Leave Section empty only if none are active.
Include at least one parent with a mobile. History returns settings.boards and methods.
Pass boardId and method (NONE, MANUAL or SMS) for template, preview and confirmation.
Do not remove the hidden Choices sheet. Published application and admission questions
use the selected board. Required unsupported fields still require individual registration.
Invitation management is separately authorized. Confirmation issues invitations, not
passwords. Existing accounts must authenticate at activation; siblings share a parent invite.
Direct student invitations additionally require STUDENT_INVITATIONS and invitations.student.

Migration 210: preview returns totals and row status New, Unchanged, Modified
or Conflict. A job can include conflicts. Only New and approved Modified rows
are written. Confirm accepts optional approved (unique Excel line numbers,
default []). Changes include field, before and after. Student edits support
first/last name and roll within the same enrollment. Protected differences
are conflicts. Existing records do not trigger invitations. A changed snapshot
requires a fresh preview. Replaying a completed job returns counts, not links.

Base path:
`/v1/students`

---

## Student List / Detail

### GET /v1/students/list
List students visible to current user.

Supports:
- pagination
- search
- campus filter
- academic_year filter
- status filter

### POST /v1/students/upsert
Create/update student with embedded parent/guardian sections.

### PATCH /v1/students/archive
Archive student.

### PATCH /v1/students/restore
Restore archived student.

---

## Sensitive Detail

### GET /v1/students/sensitive
Get sensitive fields for student and parents.

Permission:
`students.sensitive.view`

Rules:
- reason required
- audited read
- masked + unmasked handled by policy

---

## Lookups

### GET /v1/students/lookups
Returns lookup data used by student screens:
- institutions
- campuses
- academic years
- courses
- boards
- sections

UI rule:
- if one institution in list, client auto-selects and hides selector.

---

## Field Policy APIs

### GET /v1/students/field-policy/effective
Resolve effective field policy for target context.

Query:
- institutionId
- boardId (optional)

Response:
- field policy matrix with `visible`, `required`, `editable`, `defaultValue`, `validationRule`

### GET /v1/students/field-policy/software
Get software-level default student field policy.

### PUT /v1/students/field-policy/software
Update software-level default student field policy.
Permission: platform/company roles only.

### GET /v1/students/field-policy/institution
Get institution-level overrides.

### PUT /v1/students/field-policy/institution
Update institution-level overrides.
Permission: institution admins/company as per access rules.

### GET /v1/students/field-policy/boards
Get board-aware policy mappings for selected institution/board context.

### PUT /v1/students/field-policy/boards
Update board-aware policy mappings.
Permission: company roles and allowed institution admins.

---

## Planned APIs (next phases)

### Promotion
- POST /v1/students/promote

### Transfer / TC
- POST /v1/enrollment/transfer (Bearer token, mode lifecycle, institutionId,
  source campusId, operation). Operations: list (page), request (student id,
  revision, destination, reason), cancel (request id), reject (id, reason),
  preview (id), approve (id, section or class offering in section, roll,
  dues and available credit in paise from preview). Approval is synchronous;
  reload after conflict. Cross-campus /enrollment/move is not allowed.
  Approval derives family access on the server; no account IDs or contact
  details are accepted for this step. Sign in or refresh the profile list and
  select the receiving campus using the normal authentication endpoints.
- POST /v1/students/generate-tc

### Import
- POST /v1/students/import
- GET /v1/students/import/{job_id}

### Behavior / Documents / Health
- GET/POST/PUT scoped APIs for behavior, documents, and health records
