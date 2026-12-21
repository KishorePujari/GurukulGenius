# Scheduled fees

Apply 102_advanced_fees.sql after 101. Run npm run dev:all, or supervise the
fees and notifications workers separately. No gateway configuration is required
for schedules. Existing plans remain single invoices with automation off.

Fees > New plan uses fees.plan.manage. The amount entered for each component
is its full annual/plan total. Monthly and quarterly intervals use the first
date as an anchor and clamp to month end. Term and custom schedules use explicit
dates; enter all split amounts or none. Issuing the plan creates all invoices
in one transaction. Each is independently payable, including future instalments.
The parent summary covers the selected child, campus and year, not just the
current search page. Payments and concessions reduce the balance.

POST /v1/fees/plan adds cycle, count, dates (after first due), amounts (paise),
late {kind: Fixed or Daily, rate, cap, grace} and remind (1-30 days). The fees
worker uses Indian calendar dates. A fixed fee applies once, a daily fee at
most once per running day, after grace and up to the per-invoice cap. No
backdated charges for downtime or pending checkout days. Charges do not
compound on fees alone. The ledger records each charge in fee_late_charges.

Reminder setup also requires fees.reminder.manage. When fees, notifications
and fee reminders are enabled, enqueue one message per linked parent profile
and stage: N days before, on the due date and N days after if still unpaid.
No catch-up messages for missed dates. fee_reminder_logs links each stage to
the notifications queue. Test with a non-demo school and test recipients.

POST /v1/fees/report requires fees.report.view; /export additionally requires
fees.report.export. Use kind Collections, Outstanding, Concessions or
Reconciliation, optional className and student search, from/to ISO dates.
Both require institution, campus and year. Results are scoped to one campus;
repeat per campus for multi-campus institutions. Preview shows the first 100
entries; grouped totals and Excel cover the whole selection (limit 5,000).
Collections net refunds by event date. Reconciliation is receipt comparison,
not a bank feed. Exports are audited and returned as base64 XLSX over JSON.
