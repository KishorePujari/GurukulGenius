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
