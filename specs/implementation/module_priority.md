# Module Priority & Execution Plan

Use the [School OS master tracker](school_os_tracker.md) for screen coverage, pilot journeys and test evidence.

This document defines the build order for Gurukul Genius.

It ensures:
- correct dependency order
- faster MVP delivery
- scalable architecture
- minimal rework
- early demo readiness
- cost-efficient rollout

This file is CRITICAL for Codex execution.

---

# 1. Execution Strategy

We divide implementation into 4 phases:

## Phase 1 → Foundation (Must-Have Core)
## Phase 2 → Core School Operations
## Phase 3 → Intelligence & Differentiators
## Phase 4 → Advanced & Scale Features

---

# 2. Phase 1: Foundation (Build First)

These are NON-NEGOTIABLE.

## 2.1 Authentication & Identity
Modules:
- auth
- multi-profile support
- role switching
- JWT/session

Why:
Everything depends on identity.

---

## 2.2 Institution & Tenant Setup
Modules:
- institution
- campus
- academic year
- onboarding flow

Why:
Multi-tenant base.

---

## 2.3 RBAC & Access Control
Modules:
- roles
- permissions
- overrides
- enforcement layer
- software capability control plane
- institution capability overrides
- software/institution/user layered access resolution

Why:
Security backbone.

### 2.3.1 Foundation Control Plane (Mandatory Subset)

The following screens are part of Phase 1 completion:

1. software capability global toggle
2. capability + sub-feature catalog
3. institution capability override
4. software RBAC matrix
5. institution RBAC override
6. user special grant/revoke
7. codex registration governance (doc + automation)
8. capability/RBAC audit trail

Reference:
- `specs/modules/software_capabilities/implementation_backlog.md`

---

## 2.4 Master Data System
Modules:
- code_set
- code_value
- global vs institution masters

Includes:
- boards
- departments
- designations
- attendance statuses
- fee categories
- asset categories
- languages

Why:
All forms depend on this.

---

## 2.5 UI Shell + Navigation
Modules:
- sidebar
- top bar
- mobile nav
- shell.js integration

Why:
All UI depends on shell.

---

## 2.6 Notification Foundation
Modules:
- notification queue
- template system
- delivery channels (stub)

Why:
Used across ALL modules.

---

## OUTPUT of Phase 1:
- Login working
- Role-based navigation working
- Base shell working
- Demo onboarding working

---

# 3. Phase 2: Core School Operations

This is your MVP (sellable product).

---

## 3.1 Student Management
Modules:
- student profile
- admission
- parent linkage
- student lifecycle

---

## 3.2 Staff & HR
Modules:
- staff profile
- documents
- roles
- basic HR

---

## 3.3 Attendance System ⭐ (High Priority)
Modules:
- attendance config (daily/period/session)
- take attendance
- attendance review
- leave management

Why:
Daily usage → high stickiness.

---

## 3.4 Fees & Finance (Core)
Modules:
- fee configuration
- invoice generation
- payment tracking
- overdue tracking

---

## 3.5 Basic Dashboard
Modules:
- role dashboards
- KPI cards
- summary

---

## 3.6 Communication System
Modules:
- notifications
- circulars
- basic messaging
- homework alerts

---

## OUTPUT of Phase 2:
- Fully usable school ERP
- Can onboard real schools
- Can collect fees
- Can take attendance
- Can run daily operations

---

# 4. Phase 3: Differentiators (WOW Layer)

This is where you beat competitors.

---

## 4.1 Advanced Dashboard System
Modules:
- chairman dashboard
- finance dashboard
- AI insights tab

---

## 4.2 Expense Management + P&L
Modules:
- expense tracking
- categories
- profit/loss
- budgets

---

## 4.3 Transport Management
Modules:
- routes
- tracking
- compliance alerts
- driver docs

---

## 4.4 Visitor + Smart Pickup System ⭐
Modules:
- visitor entry
- QR-based pickup
- parent arrival alerts
- teacher notification

---

## 4.5 Library System
Modules:
- catalog
- issue/return
- digital content

---

## 4.6 LMS Foundation
Modules:
- assignments
- content
- tests

---

## 4.7 AI Engines ⭐⭐⭐

Implement in this order:

1. reading_level_engine
2. academic_risk_engine
3. fee_risk_engine
4. remark_generator
5. timetable_optimizer
6. compliance_assistant
7. finance_insights_engine

---

## 4.8 Guru (AI Assistant)
Modules:
- chatbot
- data queries
- action assistant

---

## OUTPUT of Phase 3:
- Premium product
- Strong differentiation
- AI-powered experience
- Demo wow-factor

---

# 5. Phase 4: Advanced & Scale Features

---

## 5.1 Payroll & Tax System
Modules:
- payroll config
- salary processing
- tax (old/new regime)
- proof submission

---

## 5.2 Advanced Finance
Modules:
- reconciliation
- GST reports
- export systems

---

## 5.3 Advanced LMS + AI Tutor ⭐
Modules:
- personalized learning
- adaptive content
- skill training
- financial literacy learning

---

## 5.4 Reporting Engine (Configurable PDFs)
Modules:
- dynamic reports
- templates
- export

---

## 5.5 Multi-App Ecosystem
Modules:
- marketplace (future)
- plugins
- integrations

---

## 5.6 Performance & Scale
Modules:
- caching
- load balancing
- regional routing
- offline sync

---

# 6. Parallel Work Streams

These can run alongside phases:

## A. UI/UX polish
## B. Mobile optimization
## C. Offline support
## D. Demo system
## E. Notification delivery scaling

---

# 7. MVP Definition (Very Important)

Your MVP = Phase 1 + Phase 2

Must include:
- login
- roles
- students
- staff
- attendance
- fees
- dashboard
- notifications

---

# 8. Demo-Ready Version

Add:
- demo mode
- preloaded data
- guided experience
- Guru demo prompts

---

# 9. Key Differentiators to Focus

These must be prioritized:

- Attendance UX (carousel + animation)
- Smart pickup system
- AI dashboards
- Finance insights
- Guru assistant
- Personalized learning (later phase)

---

# 10. Risks to Avoid

- building too many modules before MVP
- skipping RBAC early
- weak mobile experience
- inconsistent UI
- over-engineering AI before data exists

---

# 11. Suggested Build Order (Step-by-Step)

1. Auth + RBAC
2. Shell + Navigation
3. Master Data
4. Student + Staff
5. Attendance ⭐
6. Fees ⭐
7. Dashboard
8. Notifications
9. Demo Mode
10. AI (start with simple engines)

---

# 12. Success Criteria

You are on track when:

- teacher can take attendance in <10 seconds
- parent can see child status instantly
- admin can track fees clearly
- dashboard shows real value
- demo impresses in 2 minutes
- AI adds visible intelligence

---

# 13. Final Rule

Always build in this order:

Foundation → Usage → Intelligence → Scale
