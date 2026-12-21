# Students Module API Contracts

## Excel import (implemented)

Use Import Excel on Students. POST JSON to /v1/people-import/{options,template,preview,confirm,history}
with Bearer authentication, kind "students", institutionId and campusId (except options).
Requires students.manage and STUDENT_MANAGEMENT. Staff uses kind "staff" and its own gates.
Preview accepts base64 file. Confirmation resubmits the file and jobId within 15 minutes.
Valid previews save a fingerprint, not workbook contents. History lists the last five completed imports.
Use the current academic year, class name and section. Include at least one parent with a mobile.
Imports do not create authentication accounts. Setup: see api/README.md.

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
- POST /v1/students/transfer
- POST /v1/students/generate-tc

### Import
- POST /v1/students/import
- GET /v1/students/import/{job_id}

### Behavior / Documents / Health
- GET/POST/PUT scoped APIs for behavior, documents, and health records
