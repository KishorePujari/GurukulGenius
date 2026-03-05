# Multi-Tenant Rules

## Required Scope Rules
- `institution_id` is mandatory in all tenant-owned domain tables.
- `campus_id` is optional, but when present must belong to the same institution.
- Company roles can operate cross-institution; institution roles are constrained to their institution.

## API Enforcement
- Resolve token -> active profile -> tenant access before any data operation.
- For institution roles, block access when requested institution differs from active profile institution.
- For campus-level operations, validate campus belongs to current institution.

## Messaging/Broadcast Isolation
- Communication threads/messages/inbox/delivery rows must always carry `institution_id`.
- Role broadcasts must resolve recipients only from the same institution.
- Cross-tenant profile IDs in payloads must be rejected.

## Query Rules
- Never run list/select without tenant filters on tenant tables.
- For company role views, still preserve explicit institution identifiers in response.

## Audit Expectations
- Record actor account/profile for tenant-affecting writes.
- Sensitive access must be explicitly audited with reason.
