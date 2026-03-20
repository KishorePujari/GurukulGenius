# Software Capabilities Control Plane Backlog

This backlog converts product intent into implementation order.

## P0 (Must complete first)

1. Capability + Sub-Feature Catalog screen
- add capability registry screen
- add feature matrix screen
- create/edit/deactivate feature actions

2. Separate Software RBAC vs Institution RBAC
- software RBAC baseline page
- institution RBAC override page
- clear source indicators (`GLOBAL`, `INSTITUTION`, `USER`)

3. Dedicated capability audit surface
- global/institution/user mutation history
- actor, old/new value, reason, timestamp

4. API contract alignment
- expose `/v1/software-capabilities/*` primary contract
- keep `/v1/security/*` aliases during transition

## P1 (Next)

1. Dependency management screen + API
- define hard/soft dependencies
- block invalid disable operations

2. Core capability protection
- add `is_core_capability` enforcement in mutation flows
- return clear blocked error codes

3. Effective capability APIs
- `/me/effective-capabilities`
- `/institutions/{institutionId}/effective-capabilities`

## P2 (Hardening)

1. Codex onboarding automation
- enforce registration checklist in CI/script
- fail changes when capability package is incomplete

2. Plan mapping (future-ready)
- non-blocking schema/UI placeholder

3. Audit export/reporting polish
- CSV export filters
- module/capability impact summaries

## Done Already

- software global toggles (`company_config.html`)
- capability registry (`capability_registry.html`)
- capability feature matrix (`capability_features.html`)
- institution capability override baseline (`institution_config.html`)
- user special grant/revoke (`user_access_overrides.html`)
- foundational docs:
  - `registration_workflow.md`
  - `dependency_rules.md`
  - `capability_onboarding_checklist.md`
- onboarding validation script:
  - `api/scripts/check-capability-onboarding.mjs`
  - command: `npm run check:capability-onboarding` (from `api/`)
- migration hardening for missing mappings:
  - `api/sql/migrations/065_backfill_missing_capability_permission_map.sql`
  - backfills 12 previously unmapped active capabilities with least-privilege default mappings
