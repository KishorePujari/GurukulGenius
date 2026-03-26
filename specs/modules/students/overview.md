# Students Module Overview

The Students module manages the complete learner lifecycle across schools, colleges, universities, and training institutes.

This module is responsible for:

- admission intake
- student master profile
- parent and guardian capture inside student create/edit workflow
- academic mapping
- health records
- behavior and discipline records
- documents
- promotion
- transfer
- TC / migration
- alumni conversion
- inactive lifecycle states

This module is a prerequisite for:

- attendance
- exams
- fees
- transport
- communication
- hostel
- library
- AI analytics

---

# Scope

Supported institution types:
- school
- college
- university
- training institute

Supported lifecycle stages:
- enquiry converted to admission
- active student
- transferred
- promoted
- completed
- alumni
- inactive

---

# Core Concepts

## Student
A learner enrolled under an institution and mapped to an academic structure.

## Parent / Guardian
Parent/guardian data is captured and maintained inside student create/edit screens. No separate parent-mapping screen is required.

## Academic Profile
The current academic mapping of the student for a given academic year.

## Sensitive Data
Some student data is sensitive and must be protected:
- Aadhaar
- PAN where applicable
- phone numbers
- address
- health notes

## Effective Student Form Policy
Fields shown while creating/editing a student are policy-driven.

Policy precedence:
1. software default policy
2. institution override policy
3. board-specific override policy

Each field supports policy attributes:
- `visible`
- `required`
- `editable`
- `default_value`
- `validation_rule`

---

# Key Rules

- every student must belong to an institution
- campus is required when institution has multiple campuses
- academic mapping must point to valid academic year + course + section
- student records must be auditable
- sensitive fields must be masked and permission protected
- historical academic movement must be preserved
- form fields must honor effective policy (software -> institution -> board)
- if user has only one institution in access scope, UI auto-selects and hides institution selector
