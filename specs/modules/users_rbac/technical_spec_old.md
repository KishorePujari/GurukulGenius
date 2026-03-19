# Users & RBAC Module — Technical Spec

## Backend routes
- `auth.ts` (user upsert/assignment paths)
- `security.ts`
- `recipient-preferences.ts` (preference side for comms)

## Data model
- RBAC core in early migrations (`002`, `011`, `012`, `015`).
- Role catalog and capability-permission mappings.

## Enforcement model
- API-side permission checks mandatory.
- UI hides unauthorized menus but API remains final authority.
- Access logs retained for sensitive operations.
