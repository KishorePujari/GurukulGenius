# Fees API Contracts

Base:
`/v1/fees`

Common UI rule:
- institution selector auto-hides when only one institution is available to current user
- institution selector is shown for multi-institution users

## Fee Plans

### GET /plans
List fee plans.

### POST /plans/upsert
Create or update fee plan.

### GET /plans/{id}
Get fee plan detail.

### GET /plans/{id}/components
List fee plan components.

### POST /plans/{id}/components/upsert
Create or update fee component.

### GET /plans/{id}/schedule-rules
List fee schedule rules.

### POST /plans/{id}/schedule-rules/upsert
Create or update fee schedule rule.

---

## Invoices

### GET /invoices
List invoices.

Filters:
- institution_id
- campus_id
- academic_year_id
- student_id
- program_id
- class_id
- status
- overdue_only

### POST /invoices/generate
Generate invoices for selected scope.

### GET /invoices/{id}
Get invoice detail.

### POST /invoices/{id}/adjust
Create invoice adjustment.

---

## Collections

### GET /collections
List collections.

### POST /collections/receive
Receive manual payment.

### GET /collections/{id}
Get collection detail.

### GET /collections/{id}/receipt
Get/download receipt.

---

## Discounts / Concessions

### GET /discounts
List discount/concession requests.

### POST /discounts/request
Create request.

### POST /discounts/review
Approve/reject request.

---

## Reminders

### GET /reminders
List fee reminder records / status.

### POST /reminders/send
Trigger reminder manually.

---

## Online Payments

### POST /payment-intents/create
Create online payment intent.

### GET /payment-intents/{id}
Get payment intent status.

### POST /payment-callback
Gateway callback endpoint.

---

## Reconciliation

### GET /reconciliation
List reconciliation records.

### POST /reconciliation/run
Run or submit reconciliation.

---

## Parent / Family View

### GET /parent-summary
Return ward/family fee summary, dues, invoices, receipts.

### GET /family-billing-summary
Return grouped dues for all linked wards.
