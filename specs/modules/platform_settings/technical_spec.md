# Platform Settings Module — Technical Spec

## Backend routes
- `institution.ts`
- `masters.ts` (shared catalog dependencies)
- `academics.ts` (for class assignment role structures)
- `security.ts` (software capability + institution override controls)

## Data dependencies
- Institution and campus profile tables (migration series around 009/010+).
- Capability and module permission catalogs.

## Access
- Company roles are primary operators.
- Institution-level access restricted based on route/service checks.
- Global capability control is company-only.
- Institution capability overrides are role-restricted and audited.
