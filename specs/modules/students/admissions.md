# Admissions and lifecycle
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
