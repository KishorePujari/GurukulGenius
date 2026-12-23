# Physical library release
Library (library.view) and Manage Library (library.manage) require LIBRARY_MANAGEMENT.
POST /v1/library/:action uses bearer authentication, institutionId and campusId.
schools, options and wards resolve scope. list returns paged catalog, copies,
loans, reservations or fines. Members see only their loans and holds, parents
only the selected linked student's. Staff operators use borrowers to search.
title, copy, status and policy configure the campus library. reserve records
a FIFO hold, cancel closes it. issue converts the first hold or creates a
loan. renew requires the current due date and no queue. return freezes the
daily charge after grace, settle records payment or waiver with a reference.
No payment provider is invoked. Rates are integer paise per calendar day,
dates use Asia/Kolkata. Student exit and campus transfer require clearance.
Migration 096: library_titles, library_copies, library_policy and library_loans.
See [digital reading](reading.md) for resources, recommendations and progress.

## Phase 72: Advanced library

Under the existing library.manage gate use POST scan for exact campus barcode
lookup, stockStart for a campus snapshot, stockList for paged sessions and
stockReview, stockScan and stockClose for counts. Snapshot expected shelf,
condition and outstanding loans. Record duplicate-safe observations, report
missing, unexpected and damaged copies, and preserve closed results without
changing circulation. Staff review discrepancies before changing conditions.
Camera where supported, keyboard scanner or typed input elsewhere.

Students and teachers with library.view may renew only their own eligible
loans. Show FIFO position and estimated late charges using the loan snapshot.
Parents remain read-only. Recheck digital audience on every resource open.
Migration 178 schedules due/overdue and first-in-line availability checks.
The notification worker uses active scoped recipients, preferences and the
inbox/push queue. No borrower, title or fine details in messages.
Test cross-campus denials, renewal conflicts, rechecking availability, reminder
deduplication, scan counts, discrepancy reports and immutable closed sessions.
