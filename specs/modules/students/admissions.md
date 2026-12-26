# Admissions and lifecycle

## Phase 55: academic year transition

Student Lifecycle > Academic year transition. Under STUDENT_MANAGEMENT
and students.promote use enrollment POST roster, previewYear, commitYear,
yearHistory. Use an existing active source section and later active target
year within the same school and campus. Set up offerings in Academics first.
Graduation needs no destination. The current-year switch is a separate
institution-wide operation. No automatic grade decisions or new invoices.

Preview at most 200 decisions. Validate current placements, roll uniqueness,
section reservations, offering caps and graduation clearance. Persist only
valid batches (161), bound to actor and scope. Recheck under enrollment
lock within 30 minutes. Commit atomically; repeated confirmation returns
the same result. Preserve prior enrollments, student event snapshots and
batch references. Graduation records Alumni, not public alumni registration.
Fees retain original invoice IDs and campus credit ledger. Show live prior
dues in Fees under fee permissions, never disclose amounts in lifecycle.
POST /v1/enrollment/:action with Bearer session. schools, options, list and history
resolve institution, campus and section options. Admissions uses admissions.view,
admissions.manage and admissions.approve under ADMISSIONS and STUDENT_MANAGEMENT.
Signed-in parents can enquire online and see their own requests only.
Staff can enquire, set capacity, reserve or waitlist, verify documents, cancel
and approve. Verification is a registrar attestation of documents inspected.
Approval uses the student import transaction and existing guardian invites.
Fee plan is an assignment reference only, not an invoice.

Student Lifecycle uses students.promote for move/exit and certificates.manage
for issue, under STUDENT_MANAGEMENT. Move requires access at both campuses.
Historical placement and certificate snapshots are stored in student_events.
Capacity is enforced on reservation and placement by the enrollment workflow.
Changes are transactional and audited. All application contacts are encrypted.
No public endpoints or automatic credential disclosure.

Approval accepts delivery MANUAL (web default), SMS (configured only) or NONE
(API default). Only invitations.manage with enabled school/campus access can
issue. Never rotate a sibling's existing link or restore revoked access on approval.
Manual links are returned once. SMS uses the existing encrypted invitation queue.
Use User Invitations to filter by status and explicitly replace expired links.

POST /v1/enrollment/wards takes only institutionId and a bearer session. It returns
active children for the current parent or student profile in the active school
and profile campus. Switch profiles before changing schools. This lookup does
not depend on permission to view homework or admissions.

Phase 16 (migration 121): list optionally filters by stage. All application
mutations after enquiry require id and current version. details returns the
decrypted form to managers, approvers or the submitting parent. apply records
birth date, gender, previous school and declaration. Forms are editable until
assessment scheduling. Staff schedule a written, interview or practical exam
with time, venue, maximum and pass marks. score after the start time qualifies
the applicant or allows a retest. Only approvers can exempt an applied candidate
or reject an open request with a reason. Qualified applications can reserve
or waitlist. Existing waiting, reserved and verified requests keep their stage.

verify records original birth, guardian and previous-school proof checks.
Missing or resubmission items keep the seat reserved. Transfers require school
proof. Complete checks require guardian mobile re-entry and attestation.
No scans or ID numbers are collected here. Approval copies form details to the
student and academic record. A matching name, guardian contact and compatible
birth date in an active enrollment for that year blocks duplicate conversion.
Development only: back up the ignored api/.env.students file if initialized.
Never generate a replacement for an existing STUDENT_PII_SECRET.

## Phase 69: Public intake

Admissions managers publish a current section or, when none are active, a
campus class offering for the current year. Class-only enrollment leaves the
section empty. Adding sections later prevents new class-only submissions
without changing existing applicants' placement or tracking links.
Fee configuration additionally requires fees.plan.manage. Intake snapshots fees
and the campus plan on submission. Closing intake stops new submissions only.
POST /v1/public-admissions/{info,apply,status,upload,pay,accept} via the gateway.
Use a random 256-bit private fragment for follow-up; only store its digest.
Optional JPEG copies are encrypted; managers review them alongside originals.
Use Admissions payment routing and verified live capture before assessments.
Rank passing exam results by percentage per intake target, sharing ties; exemptions
are unranked. Approvers issue time-limited letters after verification. Acceptance
allows final approval with automatic enrollment and configured fee invoices.
Check isolation, duplicate applications, unpaid/expired offers, acceptance,
document access, ranking, and atomic enrollment. Never log tracking keys.

## Phase 70: Admissions CRM

Admissions > CRM uses admissions.manage at the current institution and campus.
POST enrollment/crm (dashboard, sources, workloads, paged recovery queues),
crmSettings (join/leave assignment rotation, seat automation), crmHistory and
followUp (versioned assignment, callback, encrypted interaction notes).
Only active admissions managers may join their campus rotation. Assign open
cases to the least loaded eligible member. Track telephone, referral, web
and walk-in enquiries. Public-admissions/save and resume require the existing
portal and private key; save contact only on explicit request, never expose it
on resume. Staff may initiate audited calls. No guest notification guessing.

Migration 176 adds campus policy, rotation, follow-up fields and history.
Notification worker checks due cases, reminds the owner and escalates overdue
work to opted-in managers. No personal details in alerts. With seat automation
explicitly enabled, cancel expired unaccepted offers, then reserve vacancies
in waiting order. No automatic approval, payment changes or refunds.
Verify scope, roles, callback conflicts, resume, expiry, acceptance protection,
seat limits, repeat delivery and conversion using rollback-only fixtures.

## Phase 71: Student documents

Student Lifecycle > Documents requires STUDENT_MANAGEMENT and certificates.manage
for the selected campus. POST enrollment/{documentSettings,documentBatch,
documentRead,documentRevoke,documentVerify} with lifecycle context. Existing
issue/history continue to support legacy certificates. Print or save as PDF
from the authenticated web preview. QR contains the event UUID only; staff
verify that reference inside the same campus. No public student directory.

Migration 177 numbers certificate events, records revocations and adds
campus settings for issuer title, automatic ID cards on enrollment/placement,
Bonafide on admission and Transfer on cleared exit. All default off.
Freeze printed fields at issue. ID validity depends on active placement and
year. Reuse matching live documents in a batch of up to 50; revoke before
replacing a lost card. Check scope, roles, snapshots, reprint, revocation,
duplicate transfer protection and automatic generation in rollback tests.
