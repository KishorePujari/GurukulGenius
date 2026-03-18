# Multi-Tenant Rules

The Gurukul Genius platform is a multi-tenant SaaS system supporting multiple educational institutions on a shared infrastructure.

Strict tenant isolation is mandatory to prevent cross-institution data exposure.

All modules must follow the rules in this document.

---

# 1. Tenant Hierarchy

The system follows a hierarchical tenant structure.

Company  
→ Institution  
→ Campus  
→ Course  
→ Class  

Examples:

Invictus Education Group  
→ Gurukul Genius School  
→ Bangalore Campus  
→ CBSE Grade 8  
→ Section A

---

# 2. Required Scope Rules

All tenant-owned data must include:

- `institution_id`
- `campus_id` (when applicable)

Rules:

- `institution_id` is mandatory in all tenant-owned domain tables
- `campus_id` is optional but must belong to the same institution
- cross-institution relationships are forbidden unless explicitly allowed for company roles

Example valid relationship:


students.institution_id = campuses.institution_id


Invalid:


student.institution_id ≠ campus.institution_id


---

# 3. Token Tenant Context

All authenticated requests must derive tenant context from the session token.

The token must include:

- `user_id`
- `role`
- `institution_id`
- `campus_id` (if applicable)
- `active_profile`

The client must **never provide institution_id directly for security-sensitive operations**.

Tenant context must always be resolved server-side.

---

# 4. Role-Based Tenant Scope

## Company Roles

Company-level roles may access multiple institutions.

Roles include:

- COMPANY_CEO
- COMPANY_ASSOCIATE

Capabilities:

- cross-institution analytics
- tenant onboarding
- institutional configuration

However, responses must still include explicit institution identifiers.

---

## Institution Roles

Institution-level roles are limited to their institution.

Examples:

- CHAIRMAN
- SUPER_ADMIN
- CAMPUS_ADMIN
- PRINCIPAL
- TEACHER
- STAFF

Rules:

- all operations restricted to the institution in the token
- cross-institution requests must be rejected

---

# 5. Campus Scope Rules

When operations involve campus-specific entities:

Rules:

- campus must belong to the user's institution
- campus must exist
- campus must be active

Validation example:


SELECT id
FROM campuses
WHERE id = ?
AND institution_id = ?


---

# 6. API Enforcement

Tenant scope enforcement must occur at service layer.

Steps:

1. resolve token
2. resolve active profile
3. resolve tenant context
4. validate requested tenant scope
5. execute query with enforced tenant filters

API requests must never trust tenant identifiers sent by clients.

---

# 7. Query Safety Rules

All queries involving tenant tables must include tenant filtering.

Example safe query:


SELECT *
FROM students
WHERE institution_id = ?


Unsafe query (forbidden):


SELECT * FROM students


Rules:

- never run select queries without tenant filters
- always include institution filters in joins
- ensure index support for tenant filters

---

# 8. Messaging and Broadcast Isolation

Communication systems must enforce tenant boundaries.

All communication records must include:

- `institution_id`

Entities affected:

- communication_threads
- communication_messages
- communication_inbox
- notification_queue
- notification_delivery_logs

Rules:

- role broadcasts must resolve recipients only from the same institution
- cross-tenant profile IDs must be rejected
- notification worker must validate tenant scope before dispatch

---

# 9. Worker and Background Job Safety

Background jobs must preserve tenant boundaries.

Examples:

- notification workers
- reminder schedulers
- report generation
- analytics jobs

Rules:

- job payload must include tenant context
- worker must validate tenant scope before processing
- workers must not run queries without tenant filters

---

# 10. Cache Isolation

Cache layers must be tenant-aware.

Rules:

- cache keys must include `institution_id`
- shared caches must never mix tenants
- dashboard summaries must store tenant scope

Example cache key:


dashboard_summary:institution_id:academic_year


---

# 11. Bulk Operation Rules

Bulk operations must enforce tenant safety.

Examples:

- bulk attendance marking
- bulk student import
- broadcast messaging

Rules:

- validate all entities belong to the same institution
- reject operations containing mixed tenant records
- enforce batch size limits

---

# 12. Reporting and Analytics Isolation

Analytics queries must respect tenant boundaries.

Rules:

- reports must filter by institution
- company dashboards may aggregate multiple institutions
- institution dashboards must never include other institutions

Example filter:


WHERE institution_id = ?


---

# 13. Audit Expectations

Tenant-affecting writes must be auditable.

Audit logs must record:

- actor user_id
- actor role
- institution_id
- timestamp
- action type
- entity affected
- old value
- new value
- reason (when applicable)

Sensitive access must be explicitly audited.

Examples:

- payroll data access
- sensitive student information
- permission modifications
- attendance corrections

---

# 14. Data Export Rules

Export operations must enforce tenant boundaries.

Rules:

- exported data must contain only tenant-scoped rows
- export requests must verify RBAC permissions
- sensitive data exports must be logged

---

# 15. Security Enforcement

The following operations must always enforce tenant rules:

- reads
- writes
- updates
- deletes
- exports
- background jobs
- analytics queries
- notifications

Tenant boundaries are a **non-negotiable platform rule**.

---

# 16. Non-Negotiable Tenant Rules

All modules must:

- include `institution_id` in tenant-owned tables
- enforce tenant filtering in queries
- derive tenant context from token
- validate campus-institution relationships
- enforce tenant scope in workers
- prevent cross-tenant data leakage
- audit tenant-affecting operations