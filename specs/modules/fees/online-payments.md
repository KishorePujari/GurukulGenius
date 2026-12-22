# School fee checkout

## Bulk issuing and family checkout (107_family_payments.sql)

Stop old gateway/API and fee worker processes before rolling out migration 107.
Restart them together. Older code does not understand grouped payment attempts.

Fees > Bulk invoicing requires fees.plan.manage. Select a regular plan and
sections or the entire campus. Preview counts current active students, all
scheduled instalments, skipped invoice pairs and new value. Issue rechecks the
preview digest under the institution lock. A stale preview must be refreshed.
POST bulkOptions, bulkPreview and bulkIssue use the usual school/campus/year
scope; the latter two take plan, sections and entireCampus, and issue also
requires version from the preview.

Parents with fees.view and fees.pay can specify amount in paise on checkout
(default: balance). Each payment and any nonzero remainder must be at least INR 1.
Each link collects its exact requested amount; partial payment means a smaller
invoice allocation, not accepting arbitrary amounts on a provider link.

Fees > Family payment lists linked students within the selected institution,
campus and year. POST family returns opaque payment groups. POST familyCheckout
adds mode and items [{invoice,balance,amount}] to the usual parent scope.
Select 2-25 distinct regular invoices routed to the same merchant and mode.
The original profile can resume a group with the same allocation. Pending and
Review lock every included invoice. Check status on any included invoice.
Only the lead attempt is polled; its checkout_total is verified against the
provider. Each allocated balance is rechecked before posting any receipts.
Discrepancies go to Review for the whole group. Each receipt has a separate
ID and amount; group by provider reference to compare with the combined charge.
Special Collections stay separate and full-price. No cross-merchant split.

## UI-managed Razorpay accounts (105_payment_credentials.sql)

Run migrations. Supply a persistent FEE_CREDENTIAL_KEY (32 random bytes as 64 hex
characters) through the deployment secret manager to the gateway, regional API
and payment worker sharing the database. Generate once with openssl rand -hex 32.
Keep a protected backup outside the database. Never commit or regenerate this
key on startup: changing it without re-encrypting existing data breaks access.
Restart all processes once after deployment. Require HTTPS, protect internal
gateway traffic and disable request body logging for these endpoints.

1. Open Settings > Finance > Payment Accounts as an institution-wide admin with
   fees.accounts.manage. Choose Add Razorpay account. Start with a test key.
2. Supply a new lowercase alias, Key ID, Key Secret and independent webhook
   secret. Configure the callback path shown on screen in Razorpay under the
   public gateway host. The read-only API test does not verify webhook delivery,
   merchant ownership or bank details. Verify these separately before activation.
3. A different institution-wide administrator reviews the alias, mode and key
   suffix and activates or declines. No saved secret is returned. Propose and
   approve routing separately. No restart is needed.
4. To rotate, register a fresh alias/key, move routes after approval, resolve old
   Pending and Review attempts, then retire the old account. Retirement erases
   the encrypted credentials; the alias stays reserved. Do not revoke old keys
   at Razorpay until all old attempts have been reconciled.

POST /v1/fees/accounts/register uses the existing scope and name, key, secret,
webhook, allowLive. POST activate, decline and retire take the account id.
Credentials are institution-wide; campus routing does not grant credential
access. Existing server-configured aliases remain supported and read-only.

## Multiple accounts (104_payment_routes.sql)

Stop old workers and deploy the gateway, regional APIs and fee workers together.
Run migrations and restart all processes before approving routes. Older workers
do not understand merchant selection. Keep the original FEE_RAZORPAY_SCHOOLS
entry unchanged for legacy intents; these have no historical key fingerprint.
The original school merchant is the implicit default (alias legacy).

For legacy server provisioning only, use matching FEE_RAZORPAY_ACCOUNTS on every process:

    {
      "<institution UUID>": {
        "tuition": {"key":"rzp_test_example1","secret":"<secret>","webhook":"<unique webhook secret>"},
        "transport": {"key":"rzp_test_example2","secret":"<secret>","webhook":"<another unique secret>"}
      }
    }

Use lowercase aliases starting with a letter, up to 40 letters, digits,
underscores or hyphens. Reserve legacy, inherit and blocked. Never use account
numbers as labels. Assign each merchant a distinct webhook secret and the same
school callback URL described below. Verify the destination in the merchant
dashboard; configuring a rule does not change a bank account. Live keys require
allowLive:true per account. Do not recycle aliases or remove a key with unsettled
attempts. New attempts retain the merchant alias, mode and key fingerprint;
switching a key blocks verification until the original configuration is restored.
For rotation provision a different alias and approve replacement routes first.

Settings > Finance > Payment Accounts requires FEES_MANAGEMENT and
fees.accounts.manage. Use a second independently authorized account to approve
or reject a proposal. School-wide rules require company, chairman founder or
super admin scope. Other authorized staff can only change permitted campuses.
Rule changes take effect on approval for new checkouts only. Review account
aliases under Invoice & receipts with fees.reconcile.

Match fee plan component names ignoring case and repeated spaces. The order is
campus category, campus default, institution category, institution default,
then legacy. Blank category means default. Remove override resumes inheritance;
Block online payment stops it. Missing or changed destinations never fall
through. Issue separate invoices for components routed to different accounts.
Late charges are included in the outstanding balance.
Manual collection, payroll, split settlements and bank transfers are not routed.

Bearer POST /v1/fees/accounts/{schools,campuses,list,propose,approve,reject}.
Send institutionId for campuses and add campusId for all subsequent operations.
Propose adds institution (boolean), category (string), merchant (alias).
Approve/reject takes the pending rule id. Invoice list mode is per item;
checkout re-evaluates the route server-side, never using a client merchant.

## Original school merchant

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
FEES_MANAGEMENT, fees.view, fees.pay and the linked parent. Default: remaining INR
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
