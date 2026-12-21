# Section exam workflow
Migration 091 extends EXAMS_MANAGEMENT without overriding existing switches.
A section cycle stores term, type, scale, papers, frozen roster and results in
exam_cycles. Append-only exam_changes captures actor, action, reason and snapshots.
Each write checks the cycle version, institution, campus and year.

POST /v1/exams/:action uses a bearer session. schools, wards, options resolve
scope. list and detail take mode (view, manage, entry, report). configure saves
a draft; schedule releases it. draft/submit operate on a paper; approve locks
it. request, reject and accept track corrections. Acceptance withdraws results
and reopens only the affected paper. publish freezes grades; export requires
exams.export plus access to that published report. See api/src/services/exams.ts
for the action contract; these consolidated actions replace the proposed CRUD routes.

Exams & Results (exams.view), Manage Exams (exams.manage), Marks Entry
(exams.marks.entry) and Exam Reports (exams.report) share the web shell.
A paper's weight is relative to other included papers; absent counts as zero
and fails, exempt is excluded. Every included paper must pass. A class exam
replaces that section's normal lessons, not assembly or other sections' bookings.
