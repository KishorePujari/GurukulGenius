# Fees Module Technical Spec

## Backend Surface

Recommended route:
- fees.ts

Recommended service area:
- fee plans
- invoices
- collection
- discounts/concessions
- reminders
- online payment intents
- reconciliation
- reports
- parent fee summary

## Service Responsibilities

- resolve fee applicability by academic scope
- generate invoices from plans
- compute due/outstanding status
- manage allocation of collections to invoices
- maintain immutable payment history
- coordinate with notification architecture for reminders
- coordinate with reporting framework for receipts and exports

## Technical Rules

- invoice and payment data must be tenant-scoped
- payment history must not be overwritten destructively
- adjustments/refunds should create new rows, not mutate core history silently
- family billing must preserve linkage to student-level dues
- reconciliation must preserve external transaction references

## Performance Notes

- use summary/cache for dashboard widgets
- heavily indexed due/invoice queries required
- reminder generation should use queue/worker model
- large invoice generation may run asynchronously