# data model

Migration 146: giving_campaigns.restriction, giving_spending linking a unique Expense Books bill to one scoped campaign and optional student, giving_certificates storing numbered dated snapshots. Payment totals come from expense_transfers. Reject recurring templates for campaign bills.

145_public_giving adds campaign publication UUIDs, monthly opt-in, scoped giving_checkouts with hashed access keys, original merchant, gateway references and verification schedule. Guest payments have null actor/account. Paid invoices become separate pledges on the same donor, deduplicated by gateway payment and invoice IDs.

144_giving_controls stores scoped maker, checker, reason, provider/payout reference, date and job state. One open or completed control per pledge. giving_register projects refunded status without altering original receipt records.

Migration 143 adds giving_payments (scoped merchant snapshot and provider references) and giving_receipts (one immutable snapshot per received pledge with GIV- number). Existing closed-year receipts are numbered but excluded from postings. Dates use Asia/Kolkata.

giving_campaigns, giving_donors, giving_pledges, giving_awards and giving_updates store institution_id and campus_id. Amounts use integer paise. Scoped joins and campaign locks guard balances; fee_concessions determines scholarship status.
