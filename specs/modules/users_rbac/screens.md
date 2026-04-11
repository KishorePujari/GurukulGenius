# Users & RBAC Screens

## 1. User List
- list users
- filter by institution / campus / role / status
- add user
- open user detail

---

## 2. User Detail
- account info
- linked profiles
- status
- reset access actions
- permission overrides

---

## 3. Profile Management
- assign institution
- assign campus
- assign role
- mark default profile

---

## 4. Role Management
- view system roles
- create custom roles if allowed
- clone role
- activate/deactivate role

---

## 5. Role Permission Matrix
- role vs feature matrix
- allow/revoke permissions
- filter by capability
- source badge per cell (Global / Institution / User effective impact)
- implemented page: `rbac_matrix.html` (software baseline defaults)
- hierarchy guard: peer/higher role columns become read-only for actor

---

## 6. Tenant Role Overrides
- institution-specific role adjustments
- compare base role vs override
- bulk module-level allow/reset actions
- implemented page: `rbac_matrix_institution.html` (selected institution)
- hierarchy guard: peer/higher role columns become read-only for actor

---

## 7. User Overrides
- per-user allow/revoke
- effective permissions preview
- optional validity window + reason capture
- account picker excludes peer/higher targets for current actor

---

## 8. Access Audit
- who changed what
- permission change history
- profile switch history

---

## 9. Access Review Screen
- find risky users
- users with many overrides
- inactive accounts
- duplicate role assignments

---

## Navigation Notes

- Software RBAC defaults page is platform-scoped (company roles).
- Institution RBAC overrides page is institution-scoped.
- User overrides page is institution-scoped and role-restricted.
- Menu placement:
  - `Platform Settings` → `Role Access (Software)` (`rbac_matrix.html`)
  - `Settings` → `Access Control` → `Role Access (Institution)` (`rbac_matrix_institution.html`)
