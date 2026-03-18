# Fees Module Roles and Permissions

## Company Roles

### COMPANY_CEO / COMPANY_ASSOCIATE
Can:
- view cross-institution finance summaries
- support onboarding and debugging
- review system-level fee configurations where authorized

Cannot:
- perform institution fee operations unless explicitly granted

---

## Institution Leadership

### CHAIRMAN_FOUNDER
Can:
- view institutional fee dashboards
- review collection trends
- review due and defaulter summaries
- review discount and concession analytics

### SUPER_ADMIN
Can:
- manage fee plans
- generate invoices
- collect fees
- manage discounts/concessions
- review dues and reminders
- manage online payment settings where allowed
- reconcile payments
- generate reports and exports

### CAMPUS_ADMIN
Can:
- manage campus fee operations
- generate and review invoices
- collect fees within campus scope
- review due lists and reminders
- manage selected discounts if allowed
- run campus reports

### PRINCIPAL / VICE_PRINCIPAL
Can:
- view fee summaries and due reports
- review requests requiring approval (discounts / concessions if policy allows)
- view student fee status

Cannot:
- perform finance mutations unless explicitly allowed

---

## Operational Roles

### FEE_COLLECTOR
Can:
- view fee list
- collect payments
- generate receipts
- view dues
- initiate reminders if permitted

Cannot:
- configure core fee plans unless explicitly allowed
- perform broad finance reporting outside scope

### ACCOUNTS / FINANCE ROLE (if used)
Can:
- manage billing configuration
- reconcile transactions
- manage adjustments and refunds
- view/export finance reports

---

## Parent / Student Roles

### PARENT
Can:
- view ward dues
- view invoice history
- pay dues
- download receipts
- view reminder history
- request concession/support if workflow is enabled

### STUDENT
Can:
- view own dues where institution allows
- view receipts if permitted

---

# Suggested Permission Codes

fees.view
fees.plan.manage
fees.invoice.generate
fees.invoice.view
fees.collect
fees.receipt.view
fees.receipt.download
fees.discount.request
fees.discount.review
fees.adjust
fees.refund
fees.reconcile
fees.reminder.manage
fees.report.view
fees.report.export
fees.parent.view