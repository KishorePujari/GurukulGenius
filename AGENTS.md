# AGENTS.md
Guidelines for AI agents (Codex) working in this repository.

This repository implements **Gurukul Genius**, a scalable multi-tenant Education OS.

The platform supports:

- Schools
- Colleges
- Universities
- Training institutes

The system must scale to **lakhs of users** while remaining **low-cost, secure, and modular**.

Agents must follow the architecture and conventions defined here.

---

# 1 Product Philosophy

This system must feel like a **modern product**, not legacy ERP.

Key design goals:

- fast workflows
- minimal clicks
- mobile-first usability
- clear dashboards
- responsive UI
- scalable backend
- strict tenant isolation
- role-driven access

Focus on **usability and clarity** over unnecessary complexity.

---

# 2 Architecture Overview

The platform uses **centralized authentication with regional routing**.

System flow:

User Device
→ Global Gateway
→ Authentication Service
→ Tenant Resolver
→ Regional API Server
→ Domain Services
→ Database Cluster

All users must authenticate through the central authentication system.

Agents must **not bypass this routing model**.

---

# 3 Multi-Tenant Architecture Rules

This system is strictly **multi-tenant**.

All tenant data must include:


institution_id
campus_id (if applicable)


Rules:

- All queries must filter by institution_id
- No cross-institution data leakage
- Company-level roles may access multiple institutions
- Institution-level roles must remain scoped

Never hardcode institution identifiers.

---

# 4 Role Based Access Control

RBAC must be enforced at the **API level**.

Role families:

### Company Roles

- COMPANY_CEO
- COMPANY_ASSOCIATE

### Institution Leadership

- CHAIRMAN
- SUPER_ADMIN
- CAMPUS_ADMIN
- PRINCIPAL
- VICE_PRINCIPAL

### Academic Roles

- TEACHER
- STUDENT
- PARENT

### Operations Roles

- HR_ADMIN
- LIBRARIAN
- SECURITY
- DRIVER
- HOSTEL_WARDEN
- STORE_MANAGER
- HEALTH_OFFICER

Agents must enforce:

- UI visibility rules
- API permission checks
- audit logging for sensitive operations

---

# 5 Security Rules

Sensitive data includes:

- Aadhaar
- PAN
- personal addresses
- phone numbers
- payroll details

Security rules:

- encrypt sensitive fields
- mask sensitive data in UI
- restrict access by role
- audit all sensitive data modifications

Sensitive identifiers must never be exposed through notifications.

---

# 6 Coding Standards

Backend stack:

- Node.js
- TypeScript
- PostgreSQL

Structure:


/src
/modules
/controllers
/services
/repositories
/routes


Guidelines:

- controllers must remain thin
- business logic must be inside services
- database queries must go through repositories
- input validation required for all APIs
- migrations required for schema changes

---

# 7 UI Design System

UI must follow the platform design system.

Principles:

- clean
- minimal
- responsive
- accessible

Device expectations:

### Desktop

- dense data layout
- dashboards
- tables

### Tablet

- gallery layout

### Mobile

- simplified workflows
- large action buttons
- vertical navigation

Important modules like **attendance must support multiple UI modes**.

---

# 8 Offline First Design

Before mobile navigation, storage or sync changes, read the agreed mobile
contract in specs/architecture/offline_sync_strategy.md and the MVP-29B
evidence in MVP_READINESS.md. Update evidence there; do not treat a saved
workspace, fixture test or APK build as full offline role switching.

MVP-31: one application, not separate online and offline versions.

- Use the same bundled pages, controllers, menus, forms and validation regardless
  of connectivity. Do not create an offline page, preview or fallback renderer.
  Put storage, networking and retries behind shared data services. For feeds,
  extend GGData.collection and subscribe to committed changes.
- After initial authorized provisioning, read the encrypted database first even
  when online. On startup, resume, push or reconnection reconcile scoped deltas
  (including deletions); never fetch whole lists on each screen open. Commit
  changes before advancing revisions or notifying subscribers.
- Bind records, media, pending writes and callbacks to the verified account,
  institution, campus, profile, role and applicable child. Reject stale results,
  expired grants and revoked access. Never replay under a different identity.
  Revalidate permissions and ownership on the server for every replay.
- Persist supported writes before delivery, send promptly when reachable and
  retry idempotently. Keep first sign-in, payments, platform settings and
  other server-authoritative actions online. Never simulate acceptance.
- Verify cold start, API outage with Wi-Fi up, reconnect, role/child switches,
  denial and removal using the normal controls. Document remaining exceptions
  and distinguish bridge simulations from physical-device verification.

Offline support required for:

- attendance marking
- homework drafting
- student lookup
- message drafts

Offline actions must sync automatically when connectivity returns.

Conflicts must follow defined merge rules.

---

# 9 Notification System

Notifications are event-driven.

Channels supported:

- in-app notifications
- push notifications
- email
- SMS
- official WhatsApp integration

Rules:

- delivery must use queues
- retry logic required
- fallback channels allowed
- respect user notification preferences

---

# 10 Performance Targets

System must support large scale.

Performance goals:

- API P95 < 2 seconds
- attendance marking < 500ms perceived UI response
- dashboards should use cached summary data

Avoid expensive real-time queries.

---

# 11 Observability

All modules must support observability.

Required:

- audit logs
- metrics
- error monitoring
- queue monitoring
- health checks

---

# 12 Module Documentation

Each module must exist under:


specs/modules/<module_name>/


Each module must contain:


overview.md
roles_permissions.md
screens.md
workflows.md
data_model.md
api_contracts.md
ui_behavior.md
reports.md
acceptance_criteria.md


Agents must read module documents before implementing.

---

# 13 Implementation Workflow

Before implementing a module, agents must:

1. Read architecture documents
2. Read module documentation
3. Produce implementation plan
4. Define database schema
5. Define APIs
6. Define UI screens
7. Implement backend
8. Implement frontend
9. Add tests
10. Verify RBAC and multi-tenant rules

---

# 14 AI Features

The platform includes AI functionality:

Examples:

- personalized AI tutor
- academic performance prediction
- attendance trend analysis
- automated report comments
- parent guidance insights

Agents should design extensible systems to support future AI expansion.

---

# 15 Repository Conventions

Modules live under:


specs/modules/


Examples:


attendance
students
fees
academics
communication
transport
staff_hr


Agents must **not invent new modules without documentation**.
