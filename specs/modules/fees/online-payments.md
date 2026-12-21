# School fee checkout

Run from api: `npx tsx scripts/migrate.ts` (101_fee_payments.sql). Restart the
API and run `npm run fees:worker` as a separate supervised process against the
same database. With no configured school, manual collections remain available.

Set FEE_RAZORPAY_SCHOOLS in server secrets only. Use a distinct Razorpay merchant
per institution, not the platform subscription keys. Example shape (replace
all placeholders before use):

    FEE_RAZORPAY_SCHOOLS='{"<institution UUID>":{"key":"rzp_test_<key>","secret":"<API secret>","webhook":"<independent random webhook secret, at least 16 characters>"}}'

Use the same configuration on the gateway, regional API and worker. This
release assumes shared PostgreSQL within a deployment. Point Razorpay Payment
Link paid, cancelled and expired events to the public central HTTPS URL
`/v1/fees/payment-callback/<institution UUID>`. Sign with the corresponding
webhook secret. The raw signed body only schedules a status refresh. The
worker polls pending links even if the callback is missed. Local testing does
not require a public webhook. Never put credentials in the web or app bundle.

1. As an authorized administrator, issue a plan to an enrolled student in a non-demo school.
2. As their parent select the school and child, open Fees, then Test: Pay now.
   Confirm the amount, open Razorpay, return and check status. Test paid
   appears in Invoice & receipts but never reduces the balance.
3. Check that a student or parent without fees.pay cannot start checkout.
4. Before changing modes or merchants, resolve pending intents with the original
   credentials. For real payments provision live keys and explicitly set
   allowLive to true on that school only. Confirm settlement account ownership
   and test webhook delivery before enabling. Never reuse a school UUID for
   another merchant.

POST /v1/fees/checkout requires a bearer session, institutionId, campusId, yearId,
studentId, invoice, balance (integer paise), and mode (test or live). Requires
FEES_MANAGEMENT, fees.view, fees.pay and the linked parent. Full remaining INR
balance only, minimum INR 1. The hosted link expires after 30 minutes. A retry
uses the original reference. POST /v1/fees/check uses the same scope and
invoice; finance staff with fees.reconcile can check without studentId.

The existing receipts action returns the latest 25 online attempts. Only a
server-verified paid live link with exact currency, reference, amount and
remaining balance creates a Razorpay collection. Its reference is the provider
payment link ID, not a bank settlement ID. Pending and Review block manual
collections, refunds and concession decisions. For Review, investigate in the
merchant dashboard and escalate to finance; automatic bank refunds, settlement
matching and in-app resolution of disputed payments are not provided.

Local regression check: `npx tsx scripts/check-fee-payments.ts` uses a
rollback-only local test transaction with a seeded school and no gateway calls.

Provider references: [Payment links](https://razorpay.com/docs/api/payments/payment-links/create-standard/)
and [webhook signatures](https://razorpay.com/docs/webhooks/validate-test/).
