# Institution Onboarding Provisioning Rules

This document defines provisioning order, safety rules, retries, and rollback expectations.

---

# 1. Provisioning Order

Suggested execution order:

1. validate onboarding input
2. create institution
3. create institution branding shell
4. create campus records
5. create academic year
6. enable selected modules
7. seed roles and permissions
8. create admin account(s)
9. seed navigation and dashboards
10. apply module templates/defaults
11. apply notification/report templates
12. generate readiness checklist
13. finalize job

---

# 2. Validation Rules

Before execution:
- template must be active
- required fields must be present
- institution code/domain collisions must be checked
- admin email/mobile uniqueness must be handled
- selected modules must be valid for institution type

---

# 3. Idempotency Rules

Provisioning steps should be idempotent where practical.

Examples:
- creating role defaults should not duplicate roles if step retried
- creating module enables should upsert rather than duplicate
- readiness items can be recomputed safely

---

# 4. Retry Rules

Retry should be allowed for:
- seed failures
- template application failures
- downstream step errors
- transient service failures

Retry should not silently duplicate previously created records.

---

# 5. Rollback Rules

Provisioning should support one of the following strategies per step:
- no rollback required
- safe delete rollback
- compensating action rollback
- manual review required

Examples:
- if institution created but module seeding failed, preserve tenant shell and mark partial failure
- if admin user creation failed, retry user creation rather than full rollback

---

# 6. Readiness Rules

After provisioning, the system must check:
- admin account exists
- at least one campus exists
- academic year exists
- required settings for enabled modules exist
- key templates exist
- navigation is usable
- dashboards are available

Readiness output should classify:
- READY
- PARTIALLY_READY
- NOT_READY

---

# 7. Audit Rules

Every onboarding job must record:
- initiated_by
- input snapshot
- steps executed
- created outputs
- failures
- retries
- final readiness result

---

# 8. Safety Rules

- only company roles can run one-click onboarding by default
- partial failures must be visible
- tenant isolation begins immediately after institution creation
- template configs must be versioned or traceable