# Students — API Contracts Implemented

## MVP-06: registration templates

- GET /v1/students/field-policy/software returns rules plus templates with field
  descriptions, recommended collection stage, sensitivity and state differences.
  Company profile, students.manage and STUDENT_MANAGEMENT required. Online only.
- GET /v1/students/field-policy/effective accepts institutionId, campusId and boardId.
  Pass the selected campus explicitly for multi-campus schools. Scope is resolved
  from the token, not a supplied state. Active campus, then sole authorized campus,
  then national baseline if ambiguous. Unrecognized states also use India.
- The catalogue provides recommended defaults. Explicit software rules override
  those defaults, followed by institution and board overrides. Out-of-state
  catalogue keys are excluded. Hidden, read-only, government identifiers, APAAR
  consent, transfer certificate number and date cannot become admission requirements
  in the resolved policy. Conditional is guidance, not a runtime predicate.
- Templates contain metadata only. Sensitive labels are not an access grant.
  Adjust recommendations via reviewed migrations, bump affected template versions,
  and verify official state guidance before publication. Version is a revision
  label, not an archive of past submissions.

Base: `/v1/students`

## Implemented endpoints
- `GET /`
- `GET /lookups`
- `GET /list`
- `POST /upsert`
- `PATCH /archive`
- `PATCH /restore`
- `GET /sensitive`

## Current request examples
- `POST /upsert`: `{ token, payload: { ...studentTabsPayload } }`
- `GET /list`: supports institution/campus/search/page/pageSize/isActive/archived

## Security
- `GET /sensitive` requires reason and is audited.

## Not implemented yet
- field policy APIs (`software`, `institution`, `board`, `effective`)
- promotion/transfer/TC/import APIs
- dedicated behavior/documents/health CRUD APIs
