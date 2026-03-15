# Gurukul Genius Requirements (Current Build Baseline)

## 1) Document Control
- Product: Gurukul Genius
- Type: Consolidated BRD + PRD (implementation-aligned)
- Version: 1.0 (March 2026 baseline)
- Status: Working spec tied to current codebase

## 2) Product Scope
Gurukul Genius is a multi-tenant education operating system for schools/colleges/training institutes with role-based, institution-scoped operations.

Core capability groups currently present in the build:
- Authentication + role/context switching
- Institution/campus onboarding and setup
- Master catalogs (boards, countries, states, courses, subjects, qualifications, departments, designations, roles, academic years)
- Users + RBAC + feature capabilities + overrides
- Staff and student lifecycle screens
- Class/section/staff assignment
- Attendance (take/review/compliance/leaves/corrections/reports)
- Communication and notifications foundation
- Dashboard insights slices

## 3) Business Objectives
- Provide institution-grade workflows with strict tenant isolation.
- Support company-level control for platform governance.
- Enable role-safe operations for campus users.
- Build mobile-friendly workflows for frequent actions (attendance, approvals, communication).
- Keep architecture ready for large-scale and future AI expansion.

## 4) Tenancy & Access Objectives
- All tenant-owned entities must be institution scoped.
- Campus-scoped entities must include campus linkage where applicable.
- Company roles can operate across allowed institutions.
- Institution roles are constrained to their institution/campus context.

## 5) Security Objectives
- Sensitive identifiers must be encrypted/masked where implemented.
- Access to sensitive views must be audited.
- Feature access must be enforced in API and reflected in UI navigation.

## 6) Non-Functional Objectives
- Fast page workflows for common operations.
- Responsive UI for desktop/tablet/mobile.
- Consistent shared shell, nav, theming modes.
- Extensible module boundaries (routes/services/migrations).

## 7) Implemented vs Partial vs Planned (high level)
### Implemented (baseline)
- Auth/login + role context profile select
- Company/institution config screens
- Institution/campus management CRUD baseline
- Master data CRUD baseline
- Users + role assignment baseline
- Staff and student management baseline
- Attendance take/review/compliance/leaves/corrections/reports baseline

### Partial / in progress
- Communication workflows (compose/reports/preferences present; full provider integrations and callbacks still evolving)
- Advanced dashboard analytics completion across modules
- Unified task inbox integrations from all modules

### Planned / next
- Deeper fee flows, timetable depth, homework-to-parent workflow completion
- Extended AI assistant contextual help and guided procedures
- Final mobile push productionization and delivery observability hardening

## 8) Source-of-Truth Notes
This spec is derived from current files under:
- `web/*.html`
- `api/src/routes/*.ts`
- `api/src/services/*.ts`
- `api/sql/migrations/*.sql`

When behavior changes in code, specs must be updated in the same change set.
