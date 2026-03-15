# Fees & Payroll Module — Technical Spec

## Backend route surface
- `fees.ts`
- HR/staff related payroll support from `hr-staff.ts`

## Schema track
- `005` fees module foundations
- `006` HR/payroll foundations
- later staff/pay-rule migrations (`036`, `039+`) support payroll-linked data

## Guardrails
- Institution-scoped financial operations only.
- Role-limited actions for edit/process approvals.
