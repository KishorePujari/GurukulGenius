# Data Model Overview (Migration-Aligned)

This document summarizes schema evolution from migrations `000` to `058`.

## Core schema tracks present
- Auth + session foundations
- RBAC, capability/permission map, overrides
- Institution and campus profile structures
- Master catalogs (boards, countries, states, courses, etc.)
- Staff normalized model and validation rules
- Student normalized model and sensitive-data support
- Class/section and assignment models
- Attendance policies/sessions/leaves/reports/corrections
- Communication/notification queue foundations

## Important migration milestones
- `016` to `021`: product masters + board model transitions
- `022` to `031`: course/campus/institution academic models
- `038` to `043`: student + staff + workflow and leave policies
- `045` to `047`: communication and notifications core
- `049` to `058`: attendance policy/session/reporting/corrections upgrades

## Design rules to retain
- Strict tenant scoping columns and filters
- Soft-delete/active-state patterns where used
- Auditability on sensitive operations
- Migration-only schema changes (no manual drift)
