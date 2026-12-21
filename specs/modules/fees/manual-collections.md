# Fees: manual collection release
Fees (fees_collections.html) uses POST /v1/fees/:action, bearer authentication.
schools, options, wards, list and receipts resolve authorized scopes. Plan managers
can search students by admission number or name, create itemized plans per campus
and year and issue one invoice per student and plan. Admission plan references
are suggested, never automatically charged. Collectors record an already received
payment with a unique reference and expected balance. Receipts are append-only.
Families see only linked student invoices and receipts. For optional hosted checkout see online-payments.md.
Migration 094: fee_plans, fee_invoices and fee_collections. All amounts in paise.
Permissions fees.view, fees.plan.manage and fees.collect under FEES_MANAGEMENT.
Legacy fees.manage grants read access; new mutations require dedicated permissions.

Migration 095 adds fee_concessions, fee_receipt_events and fee_balances.
Invoice details: request (fees.discount.request) proposes a fixed reduction;
review (fees.discount.review) accepts or rejects from a different account.
refund (fees.refund) records money already returned, reopening dues.
reconcile (fees.reconcile) compares an external reference and amount with
the original receipt, logging mismatches until matched. No bank connection.
Families see outcomes and refund amounts, not internal notes or bank checks.
