# Page Contract Template

This document defines the standard structure for building any page in Gurukul Genius.

All UI pages MUST follow this contract.

This ensures:
- consistent UX across modules
- compatibility with shared shell
- predictable behavior for users
- easier development with Codex
- scalability across roles and devices

---

# 1. Page Overview

Each page must clearly define:

- module_name
- page_name
- purpose
- primary_roles
- secondary_roles (if read-only)
- main_actions
- data_sources

---

# 2. Shell Integration

## Requirements

Every page must:

- mount inside shared shell
- not recreate sidebar/topbar
- use shell-managed theme + branding
- support role-aware navigation

## Do NOT

- hardcode navigation
- override theme handling
- rebuild header/sidebar

---

# 3. Page Layout Structure

Standard structure:

[Top Context Bar]
[Filters / Quick Actions]
[Primary Content Area]
[Secondary Panels / Insights]
[Drawer / Modal Layer]


---

# 4. Top Context Bar

Must include:

- page title
- optional subtitle (context like class, campus, date)
- quick actions (max 3–4 primary)
- breadcrumb (optional for deep pages)

Examples:
- Attendance → Class 8A → Today
- Fees → Campus A → March 2026

---

# 5. Filters Section

Filters must be:

- visible (not hidden inside menus by default)
- role-aware
- persistent where applicable

Common filters:
- institution (company roles)
- campus
- class/course
- date / date range
- category/type

## Rules
- show active filters clearly
- allow reset
- preserve state on drilldown

---

# 6. Primary Content Area

This is the main working zone.

Must use standard components:
- table
- card grid
- compact list
- timeline
- charts

## Required states

Every page must support:

### 6.1 Loading State
- skeleton UI
- not blank screen

### 6.2 Empty State
- explanation
- CTA

### 6.3 Data State
- main UI

### 6.4 Error State
- clear message
- retry option

---

# 7. Secondary Panels / Insights

Optional but recommended.

Can include:
- AI insight cards
- summary panels
- quick stats
- alerts

Examples:
- attendance risk
- fee overdue summary
- expense anomaly

---

# 8. Actions

## Types of actions

### Primary actions
- top bar buttons
- clearly visible

### Row actions
- per item actions
- dropdown or inline

### Bulk actions
- appear when rows selected

### Contextual actions
- inside drawer or detail view

---

# 9. Drawer Usage

Use drawer for:

- quick detail view
- edit form
- approval flow
- preview

## Rules
- open from right (desktop)
- full screen (mobile if needed)
- close safely without losing state

---

# 10. Modal Usage

Use modal for:

- confirmation
- destructive actions
- short forms

Do NOT use modal for:
- long forms
- heavy workflows

---

# 11. Forms

Forms must follow:

- section grouping
- validation rules
- helper text
- clear save actions

See:
`forms_and_validation.md`

---

# 12. Save Behavior

## Normal mode
- save persists
- success toast shown

## Demo mode
- simulate save
- block persistence
- show demo message

---

# 13. Notifications & Feedback

After any action:

- show success toast OR
- show validation errors OR
- show system error message

Examples:
- Attendance saved
- Expense submitted
- Invalid input

---

# 14. Role Behavior

Page must define:

## For each role:
- what is visible
- what is editable
- what is hidden

Example:

Teacher:
- can mark attendance
- can edit own session

Parent:
- view only
- no edit

Admin:
- full control

---

# 15. Mobile Behavior

Every page must:

- adapt layout
- use card instead of table when needed
- avoid horizontal scroll
- respect bottom nav

---

# 16. Performance Rules

- use pagination for large data
- use lazy loading
- avoid heavy re-render
- cache where possible

---

# 17. Guru Integration

Each page must define:

- possible Guru queries
- context passed to Guru

Examples:
- "Show low attendance students"
- "Explain this expense spike"

---

# 18. Help Integration

Each page must support:

- first-time guidance
- contextual help
- optional tooltip hints

---

# 19. API Contract

Each page must define:

- GET list endpoint
- GET detail endpoint
- POST create
- PUT update
- DELETE (if allowed)

Must follow:
`api_standards.md`

---

# 20. Security Rules

Page must enforce:

- RBAC
- tenant isolation
- data masking (if sensitive)
- audit logging where needed

---

# 21. Accessibility Rules

- labels must be visible
- actions must not rely only on color
- keyboard navigation supported where possible

---

# 22. Page Example Template

Use this when defining any page:
Module: Attendance
Page: Take Attendance

Purpose:
Allow teacher to mark attendance.

Roles:
Teacher (full), Admin (full), Parent (view only)

Top Actions:

Save

Mark All Present

Filters:

Class

Date

Content:

Student list (carousel/grid/table)

States:

loading

empty

data

error

Drawer:

student detail

APIs:

GET /attendance/session

POST /attendance/mark

Guru:

"Show absent students"

"Mark all present"

Demo:

allow marking

block save


---

# 23. Non-Negotiable Rules

- every page must follow this structure
- every page must support all states
- every page must define role behavior
- every page must integrate with shell
- every page must support mobile
- every page must define APIs
- every page must handle demo mode