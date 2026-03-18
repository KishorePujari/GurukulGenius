# Attendance Module Overview

The Attendance module manages learner attendance across schools, colleges, universities, and training institutes.

It supports flexible attendance models driven by policy and academic structure.

## Supported Attendance Modes

- Daily attendance
- Period-wise attendance
- Subject/session attendance
- Mixed mode

## Core Functional Scope

- Attendance policy configuration
- Policy assignment to course/class/section
- Teacher attendance marking
- Attendance review and editing
- Leave request and approval integration
- Attendance correction workflow
- Compliance review
- Parent / ward attendance visibility
- Reports and dashboards

## Device-Specific UX

- Desktop: table-first, review matrix, reports
- Tablet: gallery-friendly and compact review
- Mobile: focus carousel, quick actions, leave-aware marking

## Key Rules

- Attendance behavior is policy-driven
- Effective policy can be assigned at institution, campus, course, class, or section level
- Leave and corrections must be reflected in review data
- All edits and sensitive actions must be auditable
- All attendance records are tenant-scoped

## Dependencies

This module depends on:

- institution management
- master data
- students
- RBAC
- multi-tenant enforcement
- notification architecture