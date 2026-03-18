# Data Model Overview

The Gurukul Genius platform follows a **normalized relational data model** using PostgreSQL.

The data model must support:

- schools
- colleges
- universities
- training institutes
- multi-tenant SaaS deployment
- lakhs of users
- regional routing
- offline sync
- auditability
- AI-ready analytics

All modules must follow these shared schema conventions.

---

# 1. Core Data Modeling Principles

## 1.1 Normalization
The system must use normalized relational design.

Rules:
- avoid mega-tables
- split domain entities into logical tables
- separate transactional data from master/reference data
- separate sensitive data into protected tables where needed
- use history tables where workflows require audit or approvals

## 1.2 Domain-Based Modeling
The schema should be divided into domains such as:

- platform and access control
- institutions and campuses
- academic structure
- student lifecycle
- staff and HR
- attendance
- timetable and exams
- fees and accounting
- payroll
- communication and notifications
- transport and safety
- library and assets
- hostel and visitor
- analytics and summary caches

## 1.3 Tenant Safety
Tenant isolation is mandatory.

Tenant-owned records must always be scoped correctly.

---

# 2. Base Fields

All major business tables must include the following common fields unless there is a very strong reason not to.

## Common Base Fields
- `id`
- `created_at`
- `updated_at`
- `created_by`
- `updated_by`
- `status`

## Optional Common Fields
Use where applicable:
- `deleted_at`
- `deleted_by`
- `is_active`
- `remarks`
- `sort_order`

---

# 3. Tenant Fields

All tenant-owned records must include:

- `institution_id`
- `campus_id` (when applicable)

## Rules
- `institution_id` is mandatory for all tenant-owned records
- `campus_id` is required only for campus-scoped entities
- if `campus_id` is present, it must belong to the same institution
- company/global catalogs may omit tenant fields if they are software-level masters

Examples:

### Institution-scoped entities
- academic years
- students
- staff
- fees
- attendance
- communication

### Campus-scoped entities
- classes
- sections
- rooms
- route stops
- campus inventory

---

# 4. Table Categories

All tables should conceptually belong to one of the following categories.

## 4.1 Reference / Master Tables
These define reusable catalog values.

Examples:
- boards
- countries
- states
- languages
- departments
- designations
- attendance_statuses
- leave_types
- fee_categories
- asset_categories

## 4.2 Core Entity Tables
These store long-lived business entities.

Examples:
- institutions
- campuses
- users
- students
- staff
- courses
- classes
- subjects
- vehicles

## 4.3 Mapping / Relationship Tables
These connect entities to each other.

Examples:
- student_parent_mappings
- course_subject_mappings
- class_teacher_assignments
- user_role_assignments
- attendance_policy_assignments

## 4.4 Transaction Tables
These store operational events and records.

Examples:
- attendance_records
- fee_invoices
- fee_payments
- leave_requests
- payroll_runs
- transport_trip_logs
- library_issue_logs

## 4.5 History / Audit Tables
These preserve change history and approvals.

Examples:
- attendance_audit_logs
- permission_audit_logs
- payroll_change_logs
- student_status_history
- leave_approval_history

## 4.6 Summary / Cache Tables
These store precomputed values for performance.

Examples:
- attendance_summary_cache
- fee_dashboard_summary
- academic_risk_summary
- notification_delivery_summary

---

# 5. Naming Conventions

## 5.1 Table Names
Use lowercase snake_case and plural names.

Examples:
- `students`
- `staff_profiles`
- `attendance_records_daily`
- `fee_payments`

Avoid:
- camelCase table names
- singular table names
- abbreviations that are unclear

## 5.2 Column Names
Use lowercase snake_case.

Examples:
- `student_id`
- `class_id`
- `institution_id`
- `created_at`

## 5.3 Foreign Key Columns
Foreign keys must use `<entity>_id` naming.

Examples:
- `student_id`
- `course_id`
- `teacher_id`
- `academic_year_id`

## 5.4 Boolean Columns
Use clear boolean names.

Examples:
- `is_active`
- `is_deleted`
- `is_default`
- `is_locked`

## 5.5 Enum-like Columns
Use descriptive text/code columns.

Examples:
- `status`
- `attendance_mode`
- `payment_status`
- `approval_status`

---

# 6. Core Entities

The following are the minimum foundational entities expected in the system.

## 6.1 Platform and Access
- institutions
- campuses
- users
- roles
- permissions
- user_role_assignments
- feature_flags
- capability_catalog
- audit_logs

## 6.2 Academic Structure
- academic_years
- terms
- courses
- classes
- sections
- subjects
- course_subject_mappings
- timetable_periods

## 6.3 Student Domain
- students
- student_sensitive_data
- student_academic_profiles
- student_health_records
- student_parents
- student_documents
- student_status_history

## 6.4 Staff Domain
- staff
- staff_sensitive_data
- staff_employment_profiles
- staff_documents
- staff_payroll_profiles
- staff_status_history

## 6.5 Academic Operations
- attendance_policies
- attendance_records_daily
- attendance_records_period
- attendance_records_subject
- exams
- exam_results
- homework_posts
- lesson_plans

## 6.6 Finance
- fee_plans
- fee_components
- fee_invoices
- fee_payments
- ledgers
- journal_entries
- expenses

## 6.7 Communication
- communication_threads
- communication_messages
- communication_inbox
- notification_templates
- notification_queue
- reminder_rules

---

# 7. Foreign Key Rules

All relationships must use foreign keys unless there is a deliberate and documented performance reason not to.

## Rules
- every FK must reference a primary key
- FK column names must be explicit
- use junction tables for many-to-many relationships
- avoid storing comma-separated IDs
- use cascading rules carefully
- prefer soft-delete compatibility over destructive cascades in business-critical tables

Examples:
- `student_id`
- `class_id`
- `course_id`
- `institution_id`
- `campus_id`

---

# 8. Status and Lifecycle Rules

Each major entity should support lifecycle state management.

## Recommended `status` Usage
Examples:
- `ACTIVE`
- `INACTIVE`
- `DRAFT`
- `PENDING`
- `APPROVED`
- `REJECTED`
- `ARCHIVED`
- `DELETED`

## Rules
- do not overload one status column with unrelated meanings
- workflow states should be explicit
- use dedicated approval/history tables where workflow complexity exists

---

# 9. Soft Delete Rules

Use soft delete for important business entities.

## Recommended Fields
- `deleted_at`
- `deleted_by`
- `is_deleted`

## Use Soft Delete For
- students
- staff
- classes
- fee configurations
- policies
- templates

## Do Not Soft Delete Where Immutable History Is Better
Examples:
- attendance records already submitted
- fee payment transactions
- audit logs
- payroll run items

For those, use status/history instead of delete.

---

# 10. Audit Logging Rules

Sensitive changes and important workflow changes must be auditable.

## Sensitive Changes Must Record
- `user_id`
- `timestamp`
- `old_value`
- `new_value`
- `reason`
- `entity_type`
- `entity_id`

## Audit Required For
- sensitive data reads
- sensitive data updates
- attendance corrections
- leave approval changes
- payroll changes
- permission changes
- policy changes
- institution/campus configuration changes

## Audit Storage Strategy
- use dedicated audit tables or centralized audit event table
- preserve actor identity and tenant context
- never overwrite old audit history

---

# 11. Sensitive Data Design

Sensitive data must be split into dedicated protected tables where appropriate.

## Sensitive Data Examples
- Aadhaar
- PAN
- salary details
- bank account details
- home address
- personal phone numbers
- medical notes where applicable

## Rules
- encrypt at rest
- mask in UI by default
- require explicit permission to view full value
- log sensitive field access with reason
- avoid duplicating sensitive fields in multiple tables

Examples:
- `student_sensitive_data`
- `staff_sensitive_data`
- `staff_bank_details`
- `staff_tax_profiles`

---

# 12. Indexing Rules

Indexes are required for performance and scale.

## Mandatory Index Patterns
- primary keys
- foreign keys
- `institution_id`
- `campus_id`
- unique business keys where needed
- commonly filtered dates
- status + tenant filters for high-traffic tables

## Examples
- `(institution_id, academic_year_id)`
- `(institution_id, class_id, date)`
- `(institution_id, status)`
- `(student_id, date)`

## Caution
- do not over-index write-heavy tables
- document non-obvious indexes

---

# 13. Unique Key Rules

Use unique constraints for business identity.

## Examples
- institution code unique
- campus code unique within institution
- student admission number unique within institution
- employee code unique within institution
- subject code unique within board/institution scope as applicable

---

# 14. Date and Time Rules

All timestamps should be stored consistently.

## Rules
- store timestamps in UTC where possible
- preserve institution timezone configuration separately
- use date-only fields for business dates where time is not required
- distinguish between:
  - `date`
  - `time`
  - `timestamp`

Examples:
- attendance date → date
- login event → timestamp
- timetable period start/end → time

---

# 15. File and Document Metadata Rules

File uploads should not be stored directly in business tables beyond metadata references.

## Store Metadata Such As
- `file_key`
- `file_name`
- `mime_type`
- `file_size`
- `uploaded_at`
- `uploaded_by`

Use separate document tables where possible.

Examples:
- `student_documents`
- `staff_documents`
- `leave_attachments`

---

# 16. Summary and Reporting Strategy

Operational dashboards must not rely entirely on deep live queries.

## Use Summary/Cache Tables For
- attendance trends
- fee summaries
- dashboard KPIs
- risk indicators
- notification delivery stats

## Rules
- summaries must be refreshable
- summary generation jobs must be auditable
- source-of-truth tables remain transactional tables

---

# 17. Offline and Sync Considerations

Certain modules support offline workflows.

## Sync-Friendly Data Design
- include stable IDs or temporary client references where needed
- record sync status separately in client/local queue design
- avoid requiring huge nested writes for critical offline flows
- preserve server-side audit when synced actions are applied

---

# 18. AI and Analytics Readiness

The model should support future AI use cases.

## Design Considerations
- keep raw operational data available
- create summary tables for AI-ready signals
- preserve historical trends
- avoid destructive overwrites of important educational history

Examples:
- attendance history
- marks history
- behavior history
- fee payment history
- communication engagement history

---

# 19. Schema Evolution Rules

Schema changes must be migration-driven.

## Rules
- all schema changes via migrations
- seed files for baseline master data
- avoid manual production schema edits
- document backward compatibility when changing major entities

---

# 20. Non-Negotiable Data Rules

Every module must:
- respect tenant isolation
- use normalized relational design
- use explicit foreign keys
- include base fields
- preserve auditability
- separate sensitive data where needed
- avoid mega-tables
- support performance through proper indexing and summaries