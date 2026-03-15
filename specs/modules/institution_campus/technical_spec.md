# Institution & Campus Module — Technical Spec

## Backend routes/services
- Route: `institution.ts`
- Services: institution lifecycle service methods in `institution-service.ts`

## Data model references
- Institution profile fields and campus profile fields migrations.
- Course enabling and section mappings linked to campus entities.

## Guardrails
- Tenant isolation in all listing/detail mutations.
- Role checks before create/update/activate/deactivate actions.
