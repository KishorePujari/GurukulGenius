# Master Data Module Overview

The Master Data module provides centralized management of reference catalogs used across the Gurukul Genius platform.

The module ensures:

- standardized platform reference values
- configurable institution-level masters
- operational campus-level masters
- consistent dropdown catalogs across modules

Master data must not be duplicated across modules.

Instead, all modules must reference governed master catalogs.

---

# Master Data Categories

Master data belongs to one of four scopes:

PLATFORM  
INSTITUTION  
CAMPUS  
HYBRID  

---

# Platform Masters

Editable only by company roles.

Examples:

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

Institutions may use but cannot modify platform masters.

---

# Institution Masters

Editable by institution administrators.

Examples:

- subjects
- grading_scales
- attendance_policies
- fee_plans
- notification_templates
- exam_types
- certificate_templates
- report_templates

---

# Campus Masters

Editable by campus administrators.

Examples:

- sections
- classrooms
- periods
- routes
- stops
- holiday_calendar

---

# Hybrid Masters

Platform provides defaults but institutions may override.

Examples:

- subjects
- notification_templates
- report_templates
- certificate_templates
- grading_scales

---

# Master Data Objectives

The system must:

- support tenant isolation
- allow scoped overrides
- allow UI-driven management
- enforce RBAC restrictions
- support caching for fast lookup