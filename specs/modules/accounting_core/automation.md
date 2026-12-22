# Accounting automation (migration 111)

Use Settings > Finance > Expenses & Ledgers. Select a month in the target
April-March year. Financial year always covers all campuses. Reports use paise
internally and INR in the workbook. Only recorded sources are included; verify
opening balances, clearing accounts, payroll liabilities and any assets outside
the platform. This is not an audited statutory balance sheet.

Publish payroll to book net salary and deductions as separate payables against
earned payroll cost. No staff detail is copied. Earlier approved monthly runs
can be imported in batches of 50 after checking for manually entered salaries.
This does not initiate salary transfers or clear liabilities.

On an approved original bill from this or last month choose Repeat monthly.
The fee worker polls every five minutes. The due date is the original day or
month end, whichever comes first. Generated bills are pending; stopping does
not cancel existing bills. Never reuse AUTO- references.

Set BOOK_DOCUMENT_SECRET (independent random secret, at least 32 characters)
on every API instance in the region. Back it up securely: replacing it without
re-encryption makes earlier documents unreadable. Attach one PDF/JPEG/PNG up
to 3 MiB to a pending bill. Downloads require fees.books.documents. File
headers are checked, not malware scanned. Treat downloaded files as untrusted.

Bearer POST /v1/fees/books/ with existing institutionId, campusId, month fields:
- schedule, stop: id of approved bill or active schedule, manage required.
- attach, document: bill id; attach also needs manage, mime and base64 content.
- annual, export, backfill, close, reopen: null campusId. Export requires
  fees.books.export and returns base64 XLSX. Backfill requires confirmed=true
  and fees.books.close. Close and reopen need the annual version and reason.
- Close uses fees.books.close, blocks unfinished years, unresolved source
  activity and missing or stale gateway daily reconciliations. First close
  locks all earlier periods too. Subsequent closes are sequential. Reopen
  latest first with fees.books.reopen (not assigned to super admins by default).
  Snapshot and reopen reason stay in book_years. Source writes fail with P6100.

Run the rollback checks check-payroll.ts, check-fee-payments.ts and mocked
browser check-books-ui.cjs. Use a staging copy before closing a production year.
