# AGENTS.md
Guidelines for AI agents (Codex) working in this repository.

This repository implements a **multi-tenant AI-powered Education OS** supporting:

- Schools
- Colleges
- Universities
- Training Institutes

The system is designed for **lakhs of users**, **offline-first mobile support**, and **multi-region scaling**.

AI agents must follow the architecture and constraints defined here.

---

# 1 Product Overview

Product Name: Gurukul Genius

Platform capabilities:

- Student lifecycle management
- Academic management
- Attendance
- Fees and accounting
- HR and payroll
- Transport
- Library
- Hostel
- LMS
- Communication system
- AI tutor
- Leadership analytics dashboards

---

# 2 Architecture Principles

The system follows:

Central Authentication Gateway  
Multi-tenant Architecture  
Region based server clusters  
Offline-first mobile apps  

Architecture flow:

User Device
→ Global Gateway
→ Auth Service
→ Tenant Resolver
→ Regional API
→ Domain Services
→ Database

Agents must NOT bypass this routing model.

---

# 3 Multi-Tenant Rules

This is a strict multi-tenant system.

All tenant-owned records MUST include:
institution_id
campus_id (if applicable)

Rules:

- All queries must filter by institution_id
- Data must never leak between institutions
- Company-level roles may access multiple institutions
- Institution-level roles cannot cross institutions

Never hardcode institution values.

---

# 4 Role Based Access Control

RBAC is enforced at API layer.

Roles include:

Company Roles
- COMPANY_CEO
- COMPANY_ASSOCIATE

Institution Roles
- CHAIRMAN_FOUNDER
- SUPER_ADMIN
- CAMPUS_ADMIN
- PRINCIPAL

Academic Roles
- TEACHER
- STUDENT
- PARENT

Operations Roles
- HR_ADMIN
- LIBRARIAN
- SECURITY
- DRIVER
- HOSTEL_WARDEN
- STORE_MANAGER
- ATTENDANT
- FEE_COLLECTOR
- FRONT_DESK

Agents must ensure:

- UI visibility rules
- API permission checks
- audit logs for sensitive actions

---

# 5 Security Rules

Sensitive data includes:

- Aadhaar
- PAN
- phone numbers
- personal addresses
- payroll data

Rules:

- Encrypt sensitive data
- Mask sensitive fields in UI
- Never send government IDs via notification channels
- Always log changes/access to sensitive records

---

# 6 Coding Standards

Backend

- Node.js
- TypeScript
- PostgreSQL

Rules:

- Controllers must remain thin
- Business logic belongs in services
- Database queries go through repositories
- All APIs must validate input
- Use migrations for schema changes

---

# 7 UI Design System

UI must follow the platform design system.

Design principles:

- clean
- modern
- minimal
- responsive

Device expectations:

Desktop
- data dense
- tables and dashboards

Tablet
- gallery layouts

Mobile
- focused workflows
- vertical layouts
- large action buttons

Attendance UI must support:

- table view
- gallery view
- focus carousel view

---

# 8 Offline First Mobile Behavior

Mobile apps must support offline mode.

Offline supported flows include:

- attendance marking
- homework posting
- message drafts
- student lookup

Offline data must sync automatically once network returns.

Conflicts must follow defined merge policies.

---

# 9 Notification System

Notifications use queue architecture.

Channels:

- in-app
- push notifications
- email
- SMS
- official WhatsApp

Rules:

- queue-based delivery
- retry logic
- fallback channels
- respect user notification preferences

---

# 10 Performance Requirements

System must support large scale.

Targets:

- API P95 < 2 seconds
- Attendance marking < 500ms perceived response
- Dashboard loads via cached summaries

Avoid heavy joins in real-time APIs.

---

# 11 Implementation Workflow for Codex

Before implementing any feature:

1. Read architecture documents
2. Read feature specification
3. Generate implementation plan
4. Define database schema
5. Define API endpoints
6. Define UI screens
7. Implement backend
8. Implement frontend
9. Add tests
10. Validate RBAC and multi-tenant rules

---

# 12 Mandatory Checks Before Code Is Accepted

For any module:

- tenant filtering enforced
- RBAC checks implemented
- audit logging added
- API validation implemented
- mobile view considered
- offline behavior evaluated

---

# 13 Design Philosophy

The system must feel like a **modern platform**, not legacy ERP.

Focus on:

- fast workflows
- minimal clicks
- clear dashboards
- elegant animations
- intuitive mobile usage

User productivity is the priority.

---

# 14 AI Features

The platform includes AI capabilities.

Examples:

- personalized AI tutor
- academic risk detection
- attendance trend analysis
- automated report comments
- parent guidance suggestions

Agents should design systems that allow future AI expansion.

---

# 15 Repository Conventions

Features are stored under:
features/
attendance/
fees/
timetable/
communication/

Each feature folder contains:

- scope
- screens
- workflows
- data model
- APIs
- acceptance criteria

Agents must read feature documents before implementing.

---

# End of AGENTS.md