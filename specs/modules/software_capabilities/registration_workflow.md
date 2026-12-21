# Capability Registration Workflow

This workflow is mandatory whenever a new capability is introduced.

## Goal
Ensure no capability is partially implemented.

## Steps

1. Define capability identity
- capability code
- capability name
- module code
- description
- allow institution override
- core capability flag

2. Register capability in catalog
- create `product_capabilities` row
- assign sort order and active status

3. Create software-level default state
- add/ensure `feature_flags` row for `scope_type='PRODUCT'`

4. Generate feature set
- default to `.view` and `.manage` for modules with read and management screens
- document exceptions for sensitive actions or management-only switches; preserve existing grants until a migration is approved

5. Bind capability to permissions
- create `capability_permission_map` rows
- ensure every capability has traceable permission mappings
- map by workflow, not by module name alone; document shared permissions and test each switch independently

6. Seed role defaults
- update `rbac_role_permissions`
- verify software-level baseline access for expected roles

7. Add page bindings and navigation
- update page binding docs
- add/update sidebar registry metadata
- ensure menu visibility is capability-aware

8. Add API guard coverage
- capability check guard
- permission check guard
- proper error codes (`CAPABILITY_DISABLED`, `RBAC_DENIED`)

9. Add audit coverage
- capability create/edit/enable/disable
- tenant override change
- mapping or dependency change

10. Verify end-to-end
- software OFF blocks all tenants
- institution OFF blocks only that institution
- role/user overrides behave correctly

## Non-Negotiable Rule
A feature is not complete unless all 10 steps above are done.
