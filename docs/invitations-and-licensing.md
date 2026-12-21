# Deployment: invitations and subscriptions

Apply outstanding migrations in order through 089 before restarting the central API,
regional workers or notification worker. Migration 087 is required by login and 088 by
school administration. Test in development with node --import tsx scripts/check-people-import.ts
from api/. It applies 083-089 twice in a rollback-only transaction. Use a development
database with an existing profile and unused fixture numbers, never production.

## Operations > User Invitations

Requires invitations.view or invitations.manage; only manage grants write access.
Default grants: company roles, Super Admin and Campus Admin. Public demo schools are
excluded. Student invitations are disabled by default (STUDENT_INVITATIONS).
Teaching staff receive TEACHER. Other staff must have an explicitly supported role
(LIBRARIAN, FRONT_DESK, ATTENDANT, SECURITY or DRIVER). Assign it in Staff Management.
Do not assign privileged roles via imports. Student direct access requires student_mobile.
Parents sharing a number are grouped per school and campus. Verify contact ownership
before issuing links, and share manual links only with the intended recipient.

The API issues up to 25 links per request. Activation links expire after 48 hours.
An existing user selects the existing-account checkbox and provides their current
password. Successful activation revokes that account's previous sessions. Activating
a role does not open a school before launch. Revoking an invitation does not revoke
an activated account; manage that separately in Users.

For external delivery configure identical INVITE_* settings and STUDENT_PII_SECRET on the
API and worker. Host web/ at INVITE_WEB_ROOT over HTTPS with the central API configured.
Run npm run notifications:worker. INVITE_PROVIDER_URL must be a trusted HTTPS adapter
that accepts a bearer token, Idempotency-Key, and JSON {channel,destination,activationUrl}.
It must honor opt-outs, handle approved channel templates, deduplicate retries and avoid
logging the payload. A 2xx response means provider acceptance, not handset receipt.
Only enable provisioned channels. Queued links use pgcrypto and are removed after
acceptance, cancellation or five attempts. Instead of an adapter, leave INVITE_PROVIDER_URL blank for direct delivery:
configure SENDGRID_API_KEY and SENDGRID_FROM for email, or TWILIO_ACCOUNT_SID and
TWILIO_AUTH_TOKEN plus TWILIO_SMS_FROM for SMS. WhatsApp uses TWILIO_WHATSAPP_FROM
(E.164 without prefix) and TWILIO_WHATSAPP_CONTENT_SID (approved template with
variable 1 for the full activation URL). Ten-digit recipients default to India.
Keep INVITE_CHANNELS empty until external delivery is approved. A retry after a lost
response can duplicate a direct message; the activation link remains single use.

## Platform Settings > Subscriptions

Company CEO gets licenses.manage by default. This controls assigning and renewing
per-school terms, not payment processing. Unassigned schools retain their prior access.
Trial and subscription terms include the final day in India. The dashboard flags terms
expiring within 30 days. Expiry blocks growth in active students and campuses, not
sign-in, editing or archiving. Limits cover manual and bulk writes including restores.
Disabling the management UI does not cancel existing agreements. No prices, automatic
charges, tax rules or subscription-based module overrides are inferred.

## Subscription billing (migration 089)

Configure API and billing worker with the same keys. Open Subscriptions > Billing.
Set final INR amounts for initial setup, monthly fee per active student and annual
maintenance. Save with billing enabled only after approval. Plan changes pause
billing until rates are re-enabled. Only current, live, non-trial schools are billed.
The first run in each India calendar month snapshots active, non-archived students.
No proration or backfill. Setup applies only on the first bill; maintenance applies
when no positive maintenance charge was issued in the preceding eleven months.
Existing bills are not repriced. This is a subscription statement, not a tax invoice.

Run npm run billing:run once or supervise npm run billing:worker (every ten minutes).
Each run processes up to 100 schools and checks up to 20 pending links. Bill this month
runs generation for one school without charging a payment instrument. A separate
Create test link action initiates Razorpay hosted checkout using test credentials
(RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET). Live requires a live key pair and explicit
BILLING_ALLOW_LIVE=true. Never put these values in web assets. Share the checkout
privately with the payer. The worker or Check payment verifies provider state; test
payments cannot settle bills. Expired/cancelled links and refunds require operator
review. No automatic debit, automatic renewal, refund processing or tax calculation.
Verify provider accounts and templates in staging before enabling real traffic.

References: [Razorpay payment links](https://razorpay.com/docs/api/payments/payment-links/create-standard/),
[Twilio messaging](https://www.twilio.com/docs/messaging/api/message-resource),
[SendGrid mail](https://www.twilio.com/docs/sendgrid/api-reference/mail-send/mail-send).
