# Students — API Contracts Implemented

## MVP-16: Placement and family access

GET /v1/students/list includes revision and boardId. Student managers receive
family names and masked phone hints. Send revision on POST /v1/students/upsert
when editing. A profile-only request may omit placement. For enrollment, send
academicYearId and courseId under academic, with sectionId when applicable.
The server derives the active offering, checks capacity and normalized rolls,
and rejects campus or year changes. Migration 221 adds lookup indexes. Current
enrollment, student events, parent contacts and audit writes share a transaction.

POST /v1/invitations/list, issue and revoke accept optional studentId alongside
institutionId and campusId. This filter requires students.manage in addition to
invitation permissions. Match only current parent contacts by contact index,
including sibling representatives. Recheck the match under lock before issuing
or revoking. Activation remains on the existing invitations endpoint.

## MVP-08: registration intake

Students/upsert (new records only) accepts payload.registration = {revision,
answers} alongside normal student attributes. Read publishedRevision and rules
from GET /v1/students/field-policy/effective with the institution, campus and
board. Only supplemental answers go into answers. Existing students are not
retroactively validated. Read supplemental values via audited sensitive details.

Public-admissions info and enquiry status return revision and application fields.
Apply/resume and enrollment/apply send registration at the body root. Save
retains contact only. Private status carries proof kinds and requiredDocuments,
not answers. Upload accepts requested JPEG copies; staff inspect originals.
Enrollment/details supplies admission questions to staff. Enrollment/approve
uses the current revision and combines staff answers with the application's
encrypted answers in student_registration_answers inside the admission transaction.
Reject stale revisions and unexpected keys. Without a published revision,
the legacy payload works. Never cache application answers or tracking secrets.

Migration 206: enrollment/portal returns enabled boards. Pass boardId to
enrollment/publish for a multi-board school. Public info returns boardId;
echo it on apply and save. Stale board and fee selections are rejected.
The intake retains the board, amount and enrollment plan across portal edits.
New public submissions require an active board if the portal specifies one.
Review and approval use the intake board, not the current portal board.

Migration 208: in admissions mode, enrollment/list returns eligible targets
in `sections`. Pass the returned `id` in the existing `section` parameter for
portal, publish, capacity, merit and enquiry actions. For `classOnly: true`,
this is the campus/year offering ID and the label is empty. The server resolves
the type within the authorized campus. Public callers still use the portal ID.
Portals and requests store either section_id or offering_id, never both.

## MVP-07: Student Registration Settings

Migration 223 extends this endpoint to both registrationType values (student
by default, or employee). An optional overrideCampusId selects a separate
versioned campus design. GET returns access (review, propose, publish).
Only authorized campus managers may propose for assigned campuses; read-only
profiles see published definitions, not drafts. Publisher access still
requires the applicable manage permission. Campus entries are sparse
standard-field mode changes. campusId without overrideCampusId is preview
context only. Effective submission versions cover both publications, not
draft edits. Use the returned submission version, not the designer revision.

Standard fields include canRequire. Preview with fields: [] resolves inherited
rules without changing or applying the draft. Preview returns availableBoards
for the authorized campus and flags boardRule on resolved rules with a board
visibility or required override. School edits are never campus-specific.

GET /v1/students/field-policy/designer returns the active school's draft, published
configuration, revision, catalogue, campuses and boards for SUPER_ADMIN.
For COMPANY_CEO and COMPANY_ASSOCIATE the initial GET lists active institutions;
GET with institutionId returns the selected school's settings. All require
students.manage and STUDENT_MANAGEMENT. Use Bearer authentication, no offline cache.
POST the same path with institutionId, revision, action (draft, preview or publish)
and fields. The target institution is authorized on each request and receives
the audit event. Preview accepts campusId and boardId and writes nothing.
Omitting campusId in preview selects All campuses (school baseline), without
changing campus fallback on actual student forms. A stale
write returns 409. Writes are atomic with an audit record. Only publish changes
the effective policy. Board overrides still take precedence.

Fields use fieldKey, mode (inherit/hidden/optional/required), optional label,
min/max (text length or numeric bounds), and when {key,equals}. Custom fields
use custom.* keys, a stage, label, inputType and choices for select. No scripts.
Hidden answers are cleared in preview. Never enter real student information.
The preview is not an enrolment endpoint. Student and public submission handling
must re-resolve rules server-side in MVP-08.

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
