# Architecture Overview

Gurukul Genius is a scalable, multi-tenant, offline-first Education OS designed for:

- Schools
- Colleges
- Universities
- Training institutes

The platform must support **lakhs of users**, multi-region deployment, low-cost delivery, role-aware UX, and future AI expansion.

---

# 1. Current Stack

## Backend
- Node.js
- TypeScript
- Express
- PostgreSQL

## Web
- HTML / CSS / JavaScript
- Reusable `shell.js` layout
- Role-aware navigation
- Per-module page scripts

## Client Wrappers
- Android wrapper: web container + native integrations
- iOS wrapper: web container + native integrations
- Windows wrapper: desktop shell / web container
- Mac wrapper: desktop shell / web container

Native integrations include:
- push notifications
- biometric/device authentication
- file access
- camera access where required

---

# 2. High-Level Architecture

All users access the system through a centralized authentication and routing layer.

Flow:

User Device  
→ Global Gateway  
→ Authentication Service  
→ Tenant Resolver  
→ Regional API Server / Cluster  
→ Domain Services  
→ Database Cluster

This enables:
- centralized login
- tenant-aware routing
- state/country-based scaling
- traffic control
- shared architecture across institution types

---

# 3. Core Architecture Principles

## 3.1 Multi-Tenant Isolation
- strict tenant isolation is mandatory
- `institution_id` must be scoped everywhere for tenant-owned data
- `campus_id` must be included where campus-level ownership applies
- no cross-institution leakage is allowed

## 3.2 RBAC and Overrides
- RBAC enforced at API layer
- role baseline permissions supported
- institution-level overrides supported
- user-level overrides supported
- feature flags and capability mapping determine behavior at:
  - software level
  - institution level
  - campus level
  - user level where allowed

Access resolution order (mandatory):
1. software capability state
2. institution capability override
3. role default permission
4. institution role override
5. user override

Global capability OFF is final and cannot be bypassed by role/user allow.

## 3.3 Secure Data Design
- sensitive data must be split into normalized tables
- sensitive values must be encrypted and masked where needed
- auditability must be preserved for:
  - sensitive reads
  - policy changes
  - payroll changes
  - attendance corrections
  - leave approvals
  - permission changes

## 3.4 Event-Driven Notifications
- notifications must be delivered asynchronously
- queue tables and worker processing model must be used
- retries and dead-letter handling required
- in-app delivery should be baseline channel
- push, email, SMS, and WhatsApp are optional delivery channels on top

## 3.5 Offline-First Support
- critical workflows should work offline where feasible
- client-side sync queues required
- conflict handling rules required
- offline language packs must be supported

---

# 4. Deployment and Scalability Model

The system must support regional clustering.

Examples:
- Karnataka cluster
- Andhra cluster
- South India cluster
- India cluster
- UAE cluster
- Global default cluster

## 4.1 Central Authentication Gateway
All users first hit a common server for:
- login
- token issuance
- tenant resolution
- session refresh

## 4.2 Tenant Resolver
The authentication layer must determine:
- institution
- campus context
- enabled modules
- region/server to route next
- branding / policy hints

## 4.3 Regional API Servers
Regional servers process application traffic for assigned institutions.

This allows:
- load distribution
- lower latency
- tenant grouping by geography
- future country/state isolation

## 4.4 Cost Optimization
To reduce running cost:
- use shared multi-tenant clusters for standard institutions
- use dedicated clusters only for premium/large customers
- prefer queue-based async processing
- prefer in-app and push before SMS where possible
- use caching for dashboards/reports
- archive old data into cold storage partitions
- use static asset CDN where applicable

---

# 5. Backend Layering

The backend must follow layered architecture.

## routes/*
Responsibilities:
- request parsing
- request validation
- response status codes
- authentication middleware wiring

## services/*
Responsibilities:
- business logic
- role checks
- tenant checks
- workflow rules
- transaction coordination

## repositories/* or sql/*
Responsibilities:
- DB operations
- domain-specific queries
- reusable query functions

## sql/migrations/*
Responsibilities:
- schema evolution
- seed rules
- base catalogs
- feature flag seeds
- capability seeds

## jobs/*
Responsibilities:
- async processors
- notification worker
- reminder scheduler
- background repair/retry jobs
- report generation jobs

## utils/* and shared/*
Responsibilities:
- common helpers
- error formatting
- date/time utilities
- audit helpers
- token helpers

---

# 6. Data Model Direction

The data model must be normalized by domain.

Domains include:
- institutions and campuses
- access control
- students
- staff
- academics
- attendance
- fees and finance
- payroll
- communication
- transport
- assets and inventory
- library
- hostel
- analytics

## Rules
- avoid wide mega-tables
- preserve referential integrity
- separate sensitive data tables where needed
- preserve history for approvals/revisions where applicable
- use summary/cache tables for high-frequency dashboards and reports

---

# 7. UI Architecture

## 7.1 Shared Shell
A single reusable application shell must be used across pages.

Example:
- `web/shell.js`

Shared shell responsibilities:
- role-aware navigation
- active tenant/profile context
- common header
- search
- notification bell
- profile switch
- theme support
- permission-based menu visibility

## 7.2 Per-Module Page Scripts
Each module should have its own page-level script.

Examples:
- students
- staff
- institution
- attendance
- access control
- notifications
- fees
- timetable

## 7.3 Responsive UX Model
### Desktop
- table-heavy
- dashboard-rich
- advanced filters
- multi-panel layouts

### Tablet
- gallery/card layouts
- compact controls
- split layouts where useful

### Mobile
- focus workflows
- simplified actions
- larger touch targets
- compact/adaptive screens
- carousel / gallery / vertical layouts where relevant

Important workflows like attendance must support device-specific interaction models.

---

# 8. Mobile, Desktop, and Wrapper Strategy

## Android
- web wrapper
- push integration
- biometric integration
- local storage / offline queue support

## iOS
- web wrapper
- push integration
- biometric integration
- local storage / offline queue support

## Windows
- desktop wrapper
- notifications
- file system integration if needed

## Mac
- desktop wrapper
- notifications
- file system integration if needed

The same core web application should power all wrappers to minimize maintenance cost.

---

# 9. Security and Audit Architecture

Security requirements:
- JWT/session validation for every protected API
- request validation for all APIs
- rate limiting on sensitive endpoints
- masked display of sensitive data
- encrypted storage of Aadhaar, PAN, payroll-sensitive fields, and other protected data

Audit architecture must cover:
- sensitive reads
- edits
- approval actions
- denials
- login/logout events
- password resets
- policy changes
- attendance corrections
- finance changes

---

# 10. Notification and Worker Architecture

Notifications follow asynchronous worker model.

## Core tables/services
- notification queue table
- communication inbox
- device tokens
- template catalog
- reminder rules
- retry/dead-letter tracking

## Delivery channels
- in-app
- push
- email
- SMS
- official WhatsApp

## Worker responsibilities
- process pending queue rows
- send by channel
- retry failures
- update statuses
- log skip/fallback reasons

---

# 11. Offline Architecture

Offline support is required for selected flows.

Priority offline flows:
- attendance marking
- homework posting draft
- message draft
- student/staff lookup cache
- selected parent-facing screens

Offline design requires:
- local storage or local DB
- sync queue
- retry handling
- conflict policy
- offline i18n language packs

---

# 12. Performance and Reliability Requirements

## Performance
- critical API target: P95 < 2s
- attendance marking should feel near-instant
- dashboard summaries should rely on optimized queries or summary tables

## Reliability
- queue retries required
- token refresh robustness required
- backup and restore drills required
- health and readiness endpoints required

---

# 13. Pending Architecture Work

The following architecture work is still pending and must be completed:

- complete notification worker for PUSH / SMS / Email / WhatsApp dispatch retries
- add durable template engine for communication messages
- add background scheduler for reminder rules
- add offline sync engine completion for mobile critical flows
- add regional tenant routing implementation if not yet completed
- add summary/cache strategy for dashboard-heavy modules
- add desktop shell packaging for Windows and Mac if not yet completed

---

# 14. Non-Negotiable Rules for All Modules

Every module must:
- follow tenant isolation
- follow RBAC and override rules
- use normalized data model
- preserve auditability
- support responsive UI
- consider mobile/tablet behavior
- use shared shell
- avoid hardcoded institution/company values
- use queue/worker model for async background actions
