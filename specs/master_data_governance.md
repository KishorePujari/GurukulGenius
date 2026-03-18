# Master Data Governance

This document defines how master data is managed in Gurukul Genius.

The goal is to ensure:

- consistency across all institutions
- flexibility where institutions need customization
- safe multi-tenant behavior
- clear role ownership
- predictable Codex implementation

Master data must never become an uncontrolled set of random tables and custom values.

---

# 1. Purpose

Master data is shared reference/configuration data used across modules.

Examples:

- boards
- departments
- designations
- attendance statuses
- leave types
- subjects
- fee categories
- asset categories
- notification templates

This document defines:

- which masters exist
- what scope they belong to
- who can manage them
- whether they can be overridden
- how they should be stored
- how they should be exposed in UI and API

---

# 2. Governance Model

Master data is governed at four levels:

1. Platform Master
2. Institution Master
3. Campus Master
4. Hybrid Master

---

# 3. Scope Definitions

## 3.1 Platform Master

Platform masters are globally managed by company roles.

These define shared semantic/system-critical values that should remain standardized.

Editable only by:

- COMPANY_CEO
- COMPANY_ASSOCIATE

Institutions may use/select these values but cannot redefine them unless explicitly supported through hybrid override.

Examples:
- boards
- departments
- designations
- attendance_statuses
- leave_types
- fee_categories
- asset_categories
- languages

---

## 3.2 Institution Master

Institution masters are managed by institution leadership.

Editable by:

- CHAIRMAN_FOUNDER
- SUPER_ADMIN
- CAMPUS_ADMIN (where explicitly allowed)

These represent institution-specific academic, policy, and operational setup.

Examples:
- subjects
- grading_scales
- fee_plans
- academic_terms
- attendance_policies
- notification_templates
- certificate_templates
- exam_types

---

## 3.3 Campus Master

Campus masters are operational/location-specific.

Editable by:

- CAMPUS_ADMIN
- PRINCIPAL (where explicitly allowed)

Examples:
- classrooms
- sections
- periods
- routes
- stops
- holiday_calendars
- room allocations

---

## 3.4 Hybrid Master

Hybrid masters have platform defaults but institutions may override or extend them.

This is the preferred model when:
- a standard default is useful
- institutions need flexibility
- the entity should not be fully uncontrolled

Examples:
- subjects
- notification_templates
- report_templates
- certificate_templates
- grading_scales
- document_types
- event_types

Hybrid structure rule:
- `institution_id = NULL` → platform default
- `institution_id = value` → institution custom/override

---

# 4. Master Ownership Rules

## Platform-only masters

These must be editable only by company roles:

- boards
- departments
- designations
- attendance_statuses
- leave_types
- fee_categories
- asset_categories
- languages
- payment_modes
- employment_types
- staff_categories
- notification_channels
- approval_statuses
- workflow_statuses
- priority_levels

Reason:
These impact multiple modules and must remain semantically consistent across the platform.

---

## Institution-managed masters

These should be editable by institution roles:

- subjects
- grading_scales
- academic_terms
- elective_groups
- syllabus_templates
- lesson_plan_templates
- exam_types
- exam_weightage_rules
- fee_plans
- fee_component_mappings
- discount_types
- scholarship_types
- fine_policies
- attendance_policies
- leave_policies
- staff_document_rules
- payroll_policies
- appraisal_templates
- notification_templates
- circular_templates
- reminder_rules
- escalation_rules
- report_templates
- certificate_templates
- content_categories
- assignment_types
- quiz_types
- learning_path_templates
- club_types
- event_types
- achievement_types
- health_screening_types
- discipline_categories

---

## Campus-managed masters

These should be editable at campus scope:

- classrooms
- labs
- room_types
- room_features
- sections
- batches
- periods
- working_days
- holiday_calendars
- seating_layout_templates
- routes
- stops
- pickup_points
- vehicles
- vehicle_document_types
- trip_slots
- library_locations
- shelves
- asset_locations
- store_locations
- hostel_buildings
- rooms
- bed_types
- mess_plans
- facility_slots
- gates
- visitor_pass_types

---

# 5. Recommended v1 Master Scope

To keep implementation practical, start with these.

## v1 Platform Masters
- boards
- departments
- designations
- attendance_statuses
- leave_types
- fee_categories
- asset_categories
- languages
- payment_modes
- document_types

## v1 Institution Masters
- subjects
- grading_scales
- academic_terms
- fee_plans
- attendance_policies
- notification_templates
- exam_types
- certificate_templates
- report_templates

## v1 Campus Masters
- sections
- classrooms
- periods
- routes
- stops
- holiday_calendar

---

# 6. Permission Rules

## Platform Masters
Manage:
- COMPANY_CEO
- COMPANY_ASSOCIATE

View:
- all institution roles
- read-only

## Institution Masters
Manage:
- CHAIRMAN_FOUNDER
- SUPER_ADMIN
- CAMPUS_ADMIN (if permitted by module policy)

View:
- relevant institution users

## Campus Masters
Manage:
- CAMPUS_ADMIN
- PRINCIPAL (where permitted)

View:
- relevant campus users

---

# 7. Data Model Strategy

Master data should be implemented using a common governance pattern.

## Option A: Dedicated Table Per Master
Use when:
- master has rich domain-specific fields
- joins and custom validations are needed

Examples:
- subjects
- attendance_policies
- fee_plans
- notification_templates

## Option B: Generic Catalog Framework
Use when:
- master is simple code-name-description data

Recommended generic tables:

### master_catalog
Defines each master type.

Fields:
- id
- master_code
- master_name
- scope_type (`PLATFORM`, `INSTITUTION`, `CAMPUS`, `HYBRID`)
- module_name
- is_active
- allow_override
- allow_custom_create
- description

### master_values
Stores actual rows.

Fields:
- id
- master_catalog_id
- institution_id nullable
- campus_id nullable
- code
- name
- description
- status
- sort_order
- metadata_json
- created_at
- updated_at
- created_by
- updated_by

### master_value_history
Optional but recommended for audit/history.

Fields:
- id
- master_value_id
- action_type
- old_value_json
- new_value_json
- actor_user_id
- institution_id
- campus_id
- reason
- created_at

---

# 8. Override Rules

Overrides must be controlled and explicit.

## Allowed Override Types
- rename label
- disable default value
- reorder display
- replace template body/layout
- extend platform catalog with new institution-only value

## Forbidden Override Types
- changing system semantic meaning of platform-critical statuses
- redefining security-sensitive workflow statuses
- changing platform-owned codes in ways that break integrations

Example:
Institution may rename display label of a fee category for UI.
Institution must not change the system code used by finance logic.

---

# 9. Code vs Name Rule

Every master value must distinguish between:

- `code` → stable machine-readable identifier
- `name` → display label
- `description` → optional explanatory text

Rules:
- business logic should use `code`
- UI should show `name`
- institutions may customize `name` where allowed
- institutions should not change `code` if code is platform-controlled

Example:

```text
code = PRESENT
name = Present

Institution may display:

Present

Attended

In Class

But internal logic still uses PRESENT.

10. Status Rules for Master Values

Each master value should support lifecycle state.

Recommended statuses:

ACTIVE

INACTIVE

DRAFT

ARCHIVED

Rules:

inactive values should not appear in new forms

inactive values must still render in old historical records

delete should generally be soft delete or archive, not hard delete

11. Audit Rules

All master changes must be auditable.

Audit logs must record:

actor_user_id

actor_role

institution_id

campus_id

master type

old value

new value

timestamp

reason

Audit required for:

create

update

activate/deactivate

override

reorder

template replacement

12. UI Governance Rules

Master management UI must be scope-aware.

Required UI sections

Platform Masters

Institution Masters

Campus Masters

Hybrid Masters

UI behavior

platform-only masters appear read-only for institution users

disabled actions must explain why

scope must be visible on each master screen

filters must support:

scope

status

active/inactive

module

forms must validate duplicate code/name combinations correctly

13. API Governance Rules

All master APIs must enforce:

RBAC

tenant scope

override rules

duplicate validation

stable code semantics

Generic patterns:

List masters

support filtering by scope, status, module

Create master value

validate scope

validate permission

validate uniqueness

Update master value

prevent forbidden code mutation

capture audit

Activate/Deactivate

ensure dependent records can still resolve old values

14. Dependency Rules

Master data powers multiple modules.

Platform masters are dependencies for:

attendance

HR

finance

inventory

communication

security workflows

Institution masters are dependencies for:

academics

exams

fees

attendance

communication

LMS

Campus masters are dependencies for:

timetable

attendance

transport

facilities

visitor management

Modules must not recreate master data locally.

They must reference the governed master source.

15. Performance Rules

Master data should be highly cacheable.

Recommended:

cache platform masters

cache institution masters with tenant key

refresh cache on master update

include institution_id in tenant-aware cache keys

Master APIs should be fast and used heavily for form lookups.

16. Master Locking Rules

The system should support locking certain masters so institutions cannot modify them.

Recommended lockable masters:

attendance_statuses

leave_types

fee_categories

asset_categories

workflow_statuses

Locking prevents institutions from breaking core semantics.

17. Suggested Initial Master Catalog
Platform Locked

boards

departments

designations

attendance_statuses

leave_types

fee_categories

asset_categories

languages

payment_modes

document_types

Institution Managed

subjects

grading_scales

academic_terms

attendance_policies

fee_plans

exam_types

notification_templates

report_templates

certificate_templates

Campus Managed

sections

classrooms

periods

routes

stops

holiday_calendar

Hybrid

subjects

notification_templates

report_templates

certificate_templates

grading_scales

document_types

18. Non-Negotiable Rules

All master data implementations must:

use explicit governance scope

enforce scope-aware permissions

separate code from display label

preserve audit history

support activation/inactivation

avoid hardcoded semantic duplication across modules

not allow institutions to break platform-critical logic