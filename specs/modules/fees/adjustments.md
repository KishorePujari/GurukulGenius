# Fees: cancellations, advances and refunds

Apply 108_fee_adjustments.sql and restart API and fees worker together.
FEES_MANAGEMENT and the standard bearer, school, campus and academic year
scope apply to POST /v1/fees/:action. Amounts are integer paise.

## Student credit

Fees > Student credit. fees.credit.manage permits staff to search enrolled
students, record a verified cash, bank or UPI advance (advance: student, amount,
method, reference, note) and apply it to a regular invoice (applyCredit: invoice,
amount, balance, credit, note). This is not an online wallet top-up or a bank
transfer. Credit belongs to one student at one institution/campus, across years.
The credit action returns 25 entries per page. Families use linked studentId
with fees.view, not the staff student parameter. Internal notes are withheld.

Advances enter Collections once; application produces a Credit receipt, not
another cash inflow. Advance rows have no class and are omitted by class filters.
Use the credit statement to track unspent balances. There is no cash-out or
sibling transfer. Keep reference numbers free of personal details.

## Cancellation

Invoice & receipts > Cancel invoice (fees.cancel). Supply invoice, current paid
and balance, and note. This permanently voids the invoice and stops reminders.
Net payments become student credit, not a refund. Credit-funded payments are
restored as part of that net amount. History remains visible. The original plan
cannot be reissued to the same student; issue a corrected plan instead.
For a paid activity cancellation releases the seat. Pending concessions,
unresolved checkouts and open refunds block cancellation.

## Refunds

Manual receipt > Record refund (fees.refund) logs money already returned.
Regular refunds reopen dues. Credit receipts cannot be refunded as cash.

Live Razorpay requests are **off by default**. Only after merchant verification
and controlled testing, enable FEE_ALLOW_LIVE_REFUNDS=true on the API and fees
worker. gatewayRefund (fees.refund): invoice, receipt, amount, note.
refundReview (fees.refund.approve): invoice, job, approve. Use a different
account. The worker verifies the original live payment link, uses a stable
refund idempotency key and polls for processed status. A family refund cannot
exceed the selected receipt allocation. Special collections require full
refund and cancellation. Do not also refund from the provider dashboard.
Old unpinned credentials or removed merchant keys require investigation.
Review blocks conflicting changes; reconcile with the provider before any
manual intervention. No automatic override or retry from Review.

Checks: npm test, tsx scripts/check-fee-payments.ts (rollback-only local
PostgreSQL), node scripts/check-fees-ui.cjs (mocked Chrome). No live refunds
are sent by these tests.
