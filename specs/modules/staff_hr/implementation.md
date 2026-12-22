# Staff operations (migration 103)

Set PAYROLL_SECRET to a persistent random secret (32 or more characters) supplied by a secret manager. Back it up securely. Losing or changing it without re-encryption makes existing terms and statements unreadable. Do not commit it. Requires PostgreSQL pgcrypto.

POST /v1/payroll/{schools,options,load,mark,save,prepare,publish,cancel} uses the regional Bearer token. Supply mode, institutionId for options, and campusId and ISO date for data operations (first day for monthly modes). Reads and writes are audited without amounts.

- Employee Attendance: attendance, staff.attendance.manage, STAFF_MANAGEMENT. Mark sends changes with id, version and status. Approved leave overrides marks. Off, Late and approved leave are paid. Mark every calendar day.
- My Leave: staff.leave.self, existing HR self summary/apply/review endpoints. Whole days inclusive. Pending requests can be cancelled. Managers use Leave Policy and hr.manage to review. The latest balance is authoritative; annual policy quota is the initial fallback. Annual resets and carry-forward need HR maintenance.
- Salary Settings: salary, payroll.settings.manage. Save id, revision (null initially), terms in integer paise (basic, allowances, pf, tax, other). Monthly effective revisions; no automatic legacy import.
- Payroll Processing: run, payroll.process for prepare with preview version; payroll.publish for independent approval with run id. Cancel a REVIEW run to correct the register. Publication is final. Active employees in the primary campus only. Check transfers, departures and account links before preparing. Monthly gross is prorated by paid calendar days, rounded once, then fixed deductions applied. No statutory calculation, filing or funds transfer.
- My Payslips: self, payslip.self.view. Only published statements bound to the staff account at publication are available. Unmatched accounts cannot retrieve the statement. Salary, run and self require PAYROLL_MANAGEMENT.

Verify with npm test, tsx scripts/check-payroll.ts (local rollback) and node scripts/check-payroll-ui.cjs (Chrome, playwright-core, mocked API).
