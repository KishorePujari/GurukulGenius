# Software Capabilities Workflows

## 1. Create New Capability Workflow

1. Open capability registry.
2. Create capability.
3. Define metadata:
   - code
   - name
   - category
   - module
   - default status
4. Generate default features.
5. Save.
6. Audit event logged.

---

## 2. Global Enable/Disable Workflow

1. Open capability.
2. Toggle global enable/disable.
3. Validate:
   - core capability restriction
   - dependency impact
4. Confirm action.
5. Save.
6. Audit event logged.
7. Navigation/UI/API behavior changes immediately.

---

## 3. Tenant Override Workflow

1. Open tenant capability overrides.
2. Select institution.
3. Select capability.
4. Toggle enabled/disabled.
5. Validate dependency rules.
6. Save.
7. Audit event logged.
8. Tenant UI/API access recalculated.

---

## 4. Add Feature Workflow

1. Open feature matrix for a capability.
2. Add feature:
   - code
   - label
   - type
3. Save.
4. RBAC system can map it to roles.
5. Audit event logged.

---

## 5. Dependency Management Workflow

1. Open dependencies.
2. Add or modify dependency.
3. Save.
4. Revalidate tenant setups.
5. Show warning if tenant has inconsistent configuration.

---

## 6. Capability Audit Review Workflow

1. Open capability audit.
2. Filter by date/capability/institution.
3. Inspect change history.
4. Export if needed.