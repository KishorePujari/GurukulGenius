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
## Central tenant routing (3A/3B)

Use the central gateway model in deployment_routing_strategy.md. Central auth, control plane,
callbacks, health and static assets stay central. For each domain request resolve the current
session profile, authorize any explicit school, then look up its server. A profile switch or
assignment change takes effect on the next request. Workers share the same PostgreSQL and
uploads in this phase. No data migration, automatic failover or independent databases.

Store deployment-approved server codes and regions in routing_servers, and one versioned
institution_routes row per assigned school. Missing assignments use LOCAL. Never fall back
on a failed remote request. Only company operators with capability.software.manage may
change assignments. Audit every change transactionally. Verify with two schools, conflicting
credentials, stale assignments, blocked targets and unavailable workers.
