# Special Collections

Apply 106_special_collections.sql and restart dev:all. Configure an approved
payment route before publishing. Use a test account for a pilot; test payments
do not confirm participation. The fee worker must run to reconcile abandoned
checkouts. Keep FEES_MANAGEMENT and CIRCULARS enabled.

## Screens and permissions

Fees > Special Collections > New collection requires fees.plan.manage and
circular.manage. Choose a campus, year, target sections (or entire campus),
title, description including cancellation terms, category, amount per student,
seat limit, date and inclusive IST deadline. The category selects the payment
route. Publication creates a special fee plan and an associated registration
Circular, not an invoice. Linked profiles are targeted at publication; the
CIRCULAR_POSTED queue respects notification flags and preferences. No SMS or
external messaging integration is required. The Participants list is the
registration record, not the generic Circular response editor.

Parent: select the child in the header and follow Review special collection
from Circulars, or open Fees > Special Collections. Requires fees.view and
circular.view. Current enrolment determines eligibility. Decline does not bill
the family. Consent and checkout additionally require fees.pay. Each student
has one registration per event. Consent, profile and time are recorded with
the reservation. A second guardian can resume an existing checkout but cannot
create another reservation. A decline can be changed before the deadline.

## Payment and capacity

The school lock serializes registration with payment verification. Reserved,
Review and Confirmed occupy seats. Checkout uses the regular fee payment intent
and its pinned merchant. The payment window is 30 minutes from reservation;
the deadline stops new registrations, not an existing checkout. Seats are
released after verified cancellation, expiry or test payment, not by a browser
timer. Provider outages may delay release. Paid live transactions create a
receipt and confirm participation. Unpaid special invoices do not contribute
to academic dues. No manual collections, discounts, automated refunds,
waitlists or post-payment cancellation in this phase.

## API and checks

Bearer POST /v1/fees/{special,publishSpecial,participants,consent,decline,registrationStatus}
uses the standard institutionId, campusId and yearId. Parent actions require
studentId. The collection field is the fee plan UUID. Publish accepts title,
category, description, sections (UUID array, empty means campus), amount in
paise, capacity, event and deadline (ISO dates). Consent requires consent=true,
amount and mode. Listings and participant rosters support page.

Run npm test, tsx scripts/check-fee-payments.ts (rollback only, local fixtures)
and node scripts/check-fees-ui.cjs (mocked Chrome). Verify production webhooks,
live receipt generation and device notification delivery separately.
