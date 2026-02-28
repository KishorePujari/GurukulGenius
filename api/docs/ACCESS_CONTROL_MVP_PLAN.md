# Access Control MVP Plan (Feature Flags + RBAC + User Overrides)

## 1) Control Hierarchy

1. Software capability defaults (product level)
2. Institution capability overrides
3. Role-based functionality mapping (institution override on top of global RBAC)
4. User-specific allow/revoke overrides

Effective resolution order:

`Software capability -> Institution capability -> Role mapping -> User override`

## 2) DB Changes

Added migration: `api/sql/migrations/011_access_control_hierarchy.sql`

### New table: `product_capabilities`
- Purpose: software-defined capability catalog (SMS, WhatsApp, Email, Push, Bot, RBAC screens etc.)
- Key columns:
  - `feature_code` (unique)
  - `feature_name`
  - `module_code`
  - `allow_institution_override`
  - `default_config_json`
  - `sort_order`
  - `is_active`

### New table: `rbac_institution_role_permissions`
- Purpose: institution-level role permission overrides on top of `rbac_role_permissions`
- Key columns:
  - `institution_id`
  - `role_id`
  - `permission_id`
  - `is_allowed`
  - `reason`
  - unique on `(institution_id, role_id, permission_id)`

### New table: `capability_permission_map`
- Purpose: explicit mapping between capability and permission catalog (traceability both ways)
- Key columns:
  - `capability_id`
  - `permission_id`
  - `is_active`
  - unique on `(capability_id, permission_id)`
- Mapping resolution:
  - Explicit map is used first
  - Module-based mapping is used as fallback only

### Updated table: `auth_account_permission_overrides`
- Added `institution_id` (nullable) to scope overrides per institution
- Added unique index by scope:
  - `(account_id, coalesce(institution_id,''), permission_id)`

### Seed expansion

Added seed: `api/sql/seeds/004_access_control_expansion.sql`

New permissions:
- `capability.software.manage`
- `capability.institution.manage`
- `rbac.manage`
- `functionality.override`
- `users.view`
- `users.manage`

Mapped by default to:
- Company: `COMPANY_CEO`, `COMPANY_ASSOCIATE`
- Institution high level: `CHAIRMAN_FOUNDER`, `SUPER_ADMIN`, `CAMPUS_ADMIN` (as applicable)
- Example business mapping: `PRINCIPAL` gets `users.view`

## 3) API Changes

New endpoints under `security` route:

- `GET /v1/security/capabilities`
- `PUT /v1/security/capabilities/software`
- `PUT /v1/security/capabilities/institution`
- `GET /v1/security/rbac/matrix`
- `PUT /v1/security/rbac/role-permission`
- `GET /v1/security/users/search`
- `GET /v1/security/users/overrides`
- `PUT /v1/security/users/overrides`

New service:
- `api/src/services/access-control-service.ts`

Runtime effective-access update:
- `api/src/services/tenant-access-service.ts` now applies:
  - institution role-permission overrides (if table exists)
  - institution-scoped account overrides (if column exists)

## 4) UI Changes (Dedicated Pages)

### Existing pages repurposed
- `web/company_config.html/js`
  - Software capability master
  - Only company roles can edit

- `web/institution_config.html/js`
  - Institution capability overrides
  - Company roles + `CHAIRMAN_FOUNDER` + `SUPER_ADMIN` can edit

### New pages added
- `web/rbac_matrix.html/js`
  - Role vs functionality matrix with toggle updates
  - Institution override aware

- `web/user_access_overrides.html/js`
  - Search user, inspect overrides, apply allow/revoke exceptions

### Navigation updates
- Updated in `web/shell.js` Admin group:
  - Software Capabilities
  - Institution Overrides
  - Role Access (RBAC)
  - User Overrides

## 5) Role Access Intent (current)

- Company roles (`COMPANY_CEO`, `COMPANY_ASSOCIATE`): full access
- Institution capability overrides: company + `CHAIRMAN_FOUNDER` + `SUPER_ADMIN`
- RBAC + User overrides: company + institution high-level admin roles

## 6) SQL Run Order (manual)

1. `api/sql/migrations/011_access_control_hierarchy.sql`
2. `api/sql/migrations/012_capability_permission_map.sql`
3. `api/sql/seeds/004_access_control_expansion.sql`
