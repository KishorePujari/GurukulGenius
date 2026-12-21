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
