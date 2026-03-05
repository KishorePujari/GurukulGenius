# Security Model

## Sensitive Data Rules
- Aadhaar and other government IDs must be encrypted at rest.
- UI must show masked values by default.
- Full sensitive values require explicit access + reason capture + audit log.

## Mandatory Controls
- No hardcoded secrets or tenant-specific constants in code.
- JWT and auth/session validation for every protected API.
- Rate limiting and request validation for critical endpoints.

## Communication Security Rules
- No Aadhaar/PAN/PII payloads in SMS/WhatsApp/email templates.
- Notification queue payloads should include only minimal summary fields.
- SOS/urgent alerts must record actor and timestamps.

## Audit Requirements
- All sensitive reads must log actor, field, reason, entity, timestamp.
- Policy changes and permission changes must be auditable.
- Salary/bank edits and government ID access must be logged.

## Storage Rules
- Use normalized tables; avoid duplicate sensitive columns in multiple tables.
- Prefer immutable history tables for approvals/revisions where applicable.
