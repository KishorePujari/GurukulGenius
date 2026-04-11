# Page Bindings Index

This document is the master index for all page binding files in Gurukul Genius.

It exists so that:

- Codex has one registry to reference
- every module binding file is discoverable
- capability coverage can be audited
- implementation order can be aligned with page definitions
- missing bindings can be identified quickly

This file should be used together with:

- specs/page_bindings/README.md
- specs/implementation/page_capability_binding.md
- specs/platform/capability_system.md
- specs/platform/capability_registry_template.md
- specs/platform/sidebar_engine.md

---

# 1. Purpose

Every UI page in Gurukul Genius must be represented in a page binding file.

This index acts as the single source of truth for:

- module binding file locations
- primary capability code per module
- major role ownership
- implementation priority
- binding completeness tracking

---

# 2. Binding Status Rules

Suggested statuses:

- PLANNED
- IN_PROGRESS
- COMPLETE
- NEEDS_REVIEW
- DEPRECATED

Use these statuses to track readiness of each module’s page bindings.

---

# 3. Module Binding Registry

## Core Identity & Access

### Users
- file: specs/page_bindings/users.md
- capability: USERS
- primary roles: COMPANY_CEO, SUPER_ADMIN, CAMPUS_ADMIN
- priority: FOUNDATION
- status: COMPLETE

### Students
- file: specs/page_bindings/students.md
- capability: STUDENTS
- primary roles: SUPER_ADMIN, CAMPUS_ADMIN, TEACHER
- priority: CORE
- status: COMPLETE

### Staff
- file: specs/page_bindings/staff.md
- capability: STAFF
- primary roles: SUPER_ADMIN, CAMPUS_ADMIN, HR_ADMIN
- priority: CORE
- status: COMPLETE

### Profile
- file: specs/page_bindings/profile.md
- capability: PROFILE
- primary roles: ALL_AUTHENTICATED_USERS
- priority: FOUNDATION
- status: COMPLETE

---

## Academics & Daily Operations

### Attendance
- file: specs/page_bindings/attendance.md
- capability: ATTENDANCE
- primary roles: TEACHER, SUPER_ADMIN, CAMPUS_ADMIN, PRINCIPAL, PARENT
- priority: HIGH
- status: COMPLETE

### Academics
- file: specs/page_bindings/academics.md
- capability: ACADEMICS
- primary roles: SUPER_ADMIN, CAMPUS_ADMIN, PRINCIPAL, TEACHER
- priority: HIGH
- status: COMPLETE

### Timetable
- file: specs/page_bindings/timetable.md
- capability: TIMETABLE
- primary roles: SUPER_ADMIN, PRINCIPAL, TEACHER, STUDENT, PARENT
- priority: HIGH
- status: COMPLETE

### Exams
- file: specs/page_bindings/exams.md
- capability: EXAMS
- primary roles: SUPER_ADMIN, PRINCIPAL, TEACHER, STUDENT, PARENT
- priority: HIGH
- status: COMPLETE

### Admissions
- file: specs/page_bindings/admissions.md
- capability: ADMISSIONS
- primary roles: FRONT_OFFICE, CAMPUS_ADMIN, PRINCIPAL
- priority: HIGH
- status: COMPLETE

---

## Finance & Business Control

### Fees
- file: specs/page_bindings/fees.md
- capability: FEES
- primary roles: SUPER_ADMIN, FINANCE, CAMPUS_ADMIN, PARENT
- priority: HIGH
- status: COMPLETE

### Expense Management
- file: specs/page_bindings/expense_management.md
- capability: EXPENSES
- primary roles: SUPER_ADMIN, FINANCE, CAMPUS_ADMIN, PRINCIPAL
- priority: HIGH
- status: COMPLETE

### Finance Analytics
- file: specs/page_bindings/finance_analytics.md
- capability: FINANCE_ANALYTICS
- primary roles: CHAIRMAN_FOUNDER, SUPER_ADMIN, FINANCE
- priority: HIGH
- status: COMPLETE

---

## Communication & Workspaces

### Communication
- file: specs/page_bindings/communication.md
- capability: COMMUNICATION
- primary roles: SUPER_ADMIN, CAMPUS_ADMIN, PRINCIPAL, TEACHER, PARENT
- priority: HIGH
- status: COMPLETE

### Notifications
- file: specs/page_bindings/notifications.md
- capability: NOTIFICATIONS
- primary roles: ALL_AUTHENTICATED_USERS
- priority: FOUNDATION
- status: COMPLETE

### Tasks
- file: specs/page_bindings/tasks.md
- capability: TASKS
- primary roles: ALL_AUTHENTICATED_USERS
- priority: HIGH
- status: COMPLETE

### Guru Workspace
- file: specs/page_bindings/guru_workspace.md
- capability: GURU
- primary roles: ALL_AUTHENTICATED_USERS
- priority: HIGH
- status: COMPLETE

### Dashboards
- file: specs/page_bindings/dashboards.md
- capability: DASHBOARDS
- primary roles: ROLE_VARIANT_BASED
- priority: HIGH
- status: COMPLETE

---

## Transport, Security, and Campus Operations

### Transport
- file: specs/page_bindings/transport.md
- capability: TRANSPORT
- primary roles: TRANSPORT_MANAGER, SUPER_ADMIN, CAMPUS_ADMIN, PARENT
- priority: HIGH
- status: COMPLETE

### Visitor Management
- file: specs/page_bindings/visitor_management.md
- capability: VISITOR_MANAGEMENT
- primary roles: SECURITY, CAMPUS_ADMIN, SUPER_ADMIN, TEACHER
- priority: HIGH
- status: COMPLETE

### Store Management
- file: specs/page_bindings/store_management.md
- capability: STORE
- primary roles: STORE_STAFF, VENDOR, CAMPUS_ADMIN, SUPER_ADMIN, PARENT
- priority: HIGH
- status: COMPLETE

### Library
- file: specs/page_bindings/library.md
- capability: LIBRARY
- primary roles: LIBRARIAN, SUPER_ADMIN, CAMPUS_ADMIN, TEACHER, STUDENT, PARENT
- priority: HIGH
- status: COMPLETE

### Hostel
- file: specs/page_bindings/hostel.md
- capability: HOSTEL
- primary roles: HOSTEL_WARDEN, CAMPUS_ADMIN, SUPER_ADMIN, PARENT
- priority: ADVANCED
- status: COMPLETE

### Health Records
- file: specs/page_bindings/health_records.md
- capability: HEALTH_RECORDS
- primary roles: HEALTH_ADMIN, SUPER_ADMIN, CAMPUS_ADMIN, PARENT
- priority: ADVANCED
- status: COMPLETE

### Assets & Inventory
- file: specs/page_bindings/assets_inventory.md
- capability: ASSETS_INVENTORY
- primary roles: ASSET_MANAGER, SUPER_ADMIN, CAMPUS_ADMIN
- priority: ADVANCED
- status: COMPLETE

### Support Ticketing
- file: specs/page_bindings/support_ticketing.md
- capability: SUPPORT_TICKETING
- primary roles: SUPPORT_AGENT, TEACHER, STAFF, PARENT
- priority: ADVANCED
- status: COMPLETE

---

## HR & Long-Term Institution Management

### HR & Payroll
- file: specs/page_bindings/hr_payroll.md
- capability: HR_PAYROLL
- primary roles: HR_ADMIN, FINANCE, SUPER_ADMIN, CAMPUS_ADMIN
- priority: ADVANCED
- status: COMPLETE

### Alumni
- file: specs/page_bindings/alumni.md
- capability: ALUMNI
- primary roles: ALUMNI_COORDINATOR, SUPER_ADMIN, CAMPUS_ADMIN
- priority: ADVANCED
- status: COMPLETE

---

## Platform Control Plane

### Settings
- file: specs/page_bindings/settings.md
- capability: SETTINGS
- primary roles: COMPANY_CEO, SUPER_ADMIN, CAMPUS_ADMIN, PRINCIPAL
- priority: FOUNDATION
- status: COMPLETE

### Software Capabilities
- file: specs/page_bindings/software_capabilities.md
- capability: SOFTWARE_CAPABILITIES
- primary roles: COMPANY_CEO, COMPANY_ASSOCIATE
- priority: FOUNDATION
- status: COMPLETE

### Institution Onboarding
- file: specs/page_bindings/institution_onboarding.md
- capability: INSTITUTION_ONBOARDING
- primary roles: COMPANY_CEO, COMPANY_ASSOCIATE
- priority: FOUNDATION
- status: COMPLETE

### Demo Mode
- file: specs/page_bindings/demo_mode.md
- capability: DEMO_MODE
- primary roles: UNAUTHENTICATED_USERS, COMPANY_CEO, COMPANY_ASSOCIATE
- priority: HIGH
- status: COMPLETE

---

# 4. Suggested Remaining / Future Binding Files

These are useful future additions if those modules/features are implemented:

- specs/page_bindings/lms.md
- specs/page_bindings/ai_learning.md
- specs/page_bindings/compliance.md
- specs/page_bindings/reporting_framework.md
- specs/page_bindings/marketplace.md
- specs/page_bindings/integrations.md
- specs/page_bindings/asset_maintenance.md
- specs/page_bindings/employee_attendance.md
- specs/page_bindings/appraisals.md
- specs/page_bindings/recipient_preferences.md

Status for these:
- PLANNED

---

# 5. Implementation Priority Map

## Foundation
These must be stable before broad scale implementation:
- profile.md
- settings.md
- software_capabilities.md
- institution_onboarding.md
- notifications.md
- users.md

## Core Daily Usage
These create real day-to-day product value:
- dashboards.md
- attendance.md
- students.md
- staff.md
- communication.md
- fees.md
- tasks.md

## Core Business / Differentiation
These strengthen owner and operations value:
- expense_management.md
- finance_analytics.md
- transport.md
- visitor_management.md
- store_management.md
- library.md
- guru_workspace.md
- demo_mode.md

## Advanced Operational Layer
These can follow once core is stable:
- exams.md
- academics.md
- timetable.md
- hr_payroll.md
- admissions.md
- hostel.md
- health_records.md
- assets_inventory.md
- support_ticketing.md
- alumni.md

---

# 6. Completeness Checklist Per Binding File

Every file listed in this index should include:

- capability code
- page list
- route per page
- page-level required feature
- action-level feature mapping
- navigation placement
- mobile behavior
- role behavior
- demo mode behavior
- Guru prompts
- data scope rules

If any of the above are missing, mark status:
- NEEDS_REVIEW

---

# 7. Codex Rules

Codex must use this index to:

- discover which page binding file to read before creating pages
- confirm whether a module already has a binding file
- determine implementation priority
- identify missing future binding files

Codex must not:
- create a new module UI without adding it to this index
- create pages for a module not listed here unless it first creates the module binding file
- treat this index as optional documentation

---

# 8. Update Rules

Whenever a new page binding file is added:

1. Add it to this index
2. Add capability code
3. Add primary roles
4. Add implementation priority
5. Add current binding status

Whenever a capability is deprecated:
- mark the file status as DEPRECATED
- keep historical reference until fully removed from platform

---

# 9. Non-Negotiable Rules

- every module with UI must appear in this index
- every page binding file must be tracked here
- Codex must consult this index before module/page generation
- implementation priority should be explicit
- status must be kept current


### Accounting Core
- file: specs/page_bindings/accounting_core.md
- capability: ACCOUNTING_CORE
- primary roles: FINANCE, SUPER_ADMIN, AUDITOR, CHAIRMAN_FOUNDER
- priority: HIGH
- status: COMPLETE

### Digital Notice Board
- file: specs/page_bindings/digital_notice_board.md
- capability: DIGITAL_NOTICE_BOARD
- primary roles: ADMIN, TEACHER, STUDENT, PARENT
- priority: HIGH
- status: COMPLETE

### Homework
- file: specs/page_bindings/homework.md
- capability: HOMEWORK
- primary roles: TEACHER, STUDENT, PARENT
- priority: HIGH
- status: COMPLETE

### Circulars
- file: specs/page_bindings/circulars.md
- capability: CIRCULARS
- primary roles: ADMIN, TEACHER, PARENT, STUDENT
- priority: HIGH
- status: COMPLETE