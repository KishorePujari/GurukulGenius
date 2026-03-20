# Role-Based Access Control (RBAC) Rules

The Gurukul Genius platform uses a layered RBAC system designed to support:

- multi-tenant SaaS
- institutional policy flexibility
- role-based permissions
- user-specific overrides
- feature flag gating

The RBAC system must be consistent across:

- API enforcement
- UI rendering
- background jobs
- reporting

---

# 1. RBAC Architecture

RBAC access is determined through layered evaluation.

Access is computed using the following sources:

1. Software default role permissions
2. Institution role overrides
3. User-specific overrides
4. Feature flag gating

These layers are applied sequentially to determine the final effective permission.

---

# 2. Enforcement Model

## Software Default Role Permissions

Role permissions are defined in:

`rbac_role_permissions`

These represent software default access for each role.

Example:

Teacher role may have:

- attendance.mark
- homework.create
- communication.send

---

## Institution Role Overrides

Institutions may customize role permissions.

Table:

`rbac_institution_role_permissions`

These allow institutions to:

- allow additional permissions
- revoke default permissions

Example:

A school may disable `communication.send` for teachers.

---

## User Permission Overrides

User-specific overrides are stored in:

`auth_account_permission_overrides`

These allow:

- granting additional permissions
- revoking permissions for specific users

Overrides may be scoped to:

- institution
- campus
- module

---

# 3. Effective Access Evaluation

Effective permissions must be resolved in the following order.

1. Resolve active user profile and role(s)
2. Load software default role permissions
3. Apply institution role overrides
4. Apply user overrides
5. Apply feature flag gating
6. Apply tenant restrictions
7. Evaluate final permission

If any stage denies a permission, the operation must be blocked.

---

# 4. Permission Naming Convention

Permissions follow this structure:


<module>.<action>


Examples:

attendance.mark  
attendance.view  
students.create  
students.update  
communication.send  
fees.collect  
fees.refund  

This structure allows predictable permission checks.

---

# 5. Permission Categories

Permissions are grouped by module domain.

## Access Permissions
Examples:

dashboard.view  
students.view  
staff.view  
attendance.view  

## Mutation Permissions

students.create  
students.update  
students.delete  

attendance.mark  
attendance.correct  

fees.collect  
fees.adjust  

## Administrative Permissions

institution.manage  
campus.manage  
rbac.manage  
notifications.manage  

## Operational Permissions

transport.route.manage  
library.issue  
hostel.allocate  

---

# 6. Communication & Notification Permissions

Communication systems use dedicated permission groups.

communication.view  
communication.send  
communication.reminder.manage  
communication.sos.send  

notifications.manage

Rules:

- communication.send allows sending messages within permitted scope
- communication.reminder.manage controls reminder policies
- communication.sos.send triggers emergency notifications
- notifications.manage controls notification configuration

---

# 7. Role Boundaries

Roles define the base access scope.

## Company Roles

Roles:

COMPANY_CEO  
COMPANY_ASSOCIATE  

Capabilities:

- cross-institution visibility
- platform analytics
- tenant onboarding
- system configuration

---

## Institution Leadership

Roles:

CHAIRMAN_FOUNDER  
SUPER_ADMIN  
CAMPUS_ADMIN  

Capabilities:

- institution management
- academic configuration
- financial oversight
- staff management

---

## Academic Roles

Roles:

PRINCIPAL  
VICE_PRINCIPAL  
TEACHER  

Capabilities:

- academic operations
- attendance
- coursework
- communication with parents

---

## Parent and Student Roles

Roles:

PARENT  
STUDENT  

Capabilities:

- view academic progress
- communication
- view attendance
- fee payments

These roles must never have administrative permissions.

---

## Operational Roles

Roles:

HR_ADMIN  
LIBRARIAN  
SECURITY  
DRIVER  
HOSTEL_WARDEN  
STORE_MANAGER  

Capabilities depend on assigned operational modules.

---

# 8. API Enforcement

RBAC must be enforced in the service layer.

Steps:

1. resolve user identity
2. resolve tenant context
3. resolve effective permissions
4. check required permission
5. allow or deny operation

Example:


if (!hasPermission(user, "attendance.mark")) {
throw RBAC_DENIED
}


APIs must never rely solely on frontend permission checks.

---

# 9. UI Permission Rules

The UI must reflect RBAC permissions clearly.

## Unauthorized Pages

Unauthorized page access must:

- redirect to dashboard
- display permission denied message

## Read-only Users

Users with read-only permissions may:

- view data
- not perform mutation actions

Mutation actions must appear disabled or hidden.

## Action Blocking

When an action is blocked by RBAC:

- UI should show explicit reason
- error message must not expose sensitive information

---

# 10. Feature Flag Interaction

Permissions may be further restricted by feature flags.

Example:

A module may exist but be disabled for an institution.

Example flags:

- lms_enabled
- transport_enabled
- hostel_enabled

Feature flags must be evaluated after RBAC permissions.

---

# 11. Tenant Interaction with RBAC

RBAC must always respect tenant boundaries.

Rules:

- user permissions cannot bypass tenant isolation
- cross-institution operations allowed only for company roles
- institution roles must remain within institution scope

Example:

Teacher from Institution A cannot access data from Institution B.

---

# 12. Bulk Operation Rules

Bulk operations must enforce RBAC for each entity.

Examples:

- bulk attendance marking
- bulk messaging
- bulk fee updates

Rules:

- validate user permission once
- validate tenant scope for each item
- reject items violating scope

---

# 13. Audit Logging

Changes to RBAC configuration must be audited.

Examples:

- role permission updates
- institution override changes
- user override changes

Audit logs must record:

- actor user_id
- institution_id
- role affected
- permission changed
- old value
- new value
- timestamp

---

# 14. Performance Considerations

Permission evaluation must remain efficient.

Strategies:

- cache resolved permissions per session
- cache role permission sets
- invalidate cache when permission updates occur

Avoid recomputing permissions repeatedly per request.

---

# 15. Security Requirements

RBAC must prevent privilege escalation.

Rules:

- users cannot grant themselves higher permissions
- permission changes must require proper authority
- company-level permissions must be tightly restricted
- API endpoints must enforce RBAC consistently

---

# 16. Non-Negotiable RBAC Rules

All modules must:

- enforce RBAC at API layer
- respect tenant boundaries
- keep software defaults separate from institution overrides
- support role overrides
- support user overrides
- respect feature flags
- provide clear UI permission feedback
- log RBAC configuration changes

---

# 17. RBAC Control Surfaces

RBAC configuration must stay split into dedicated screens:

- **Software Defaults (Platform Settings)**  
  Page: `rbac_matrix.html`  
  Scope: global software default role permissions

- **Institution Overrides (Settings > Access Control)**  
  Page: `rbac_matrix_institution.html`  
  Scope: selected institution only
