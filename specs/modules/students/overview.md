# Students Module Overview

The Students module manages the complete student lifecycle across schools, colleges, universities, and training institutes.

This module is responsible for:

- admission intake
- student master profile
- parent/guardian mapping
- academic mapping
- health records
- behavior/discipline records
- documents
- promotion
- transfer
- TC / migration
- alumni conversion
- termination / inactive lifecycle states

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
- inactive / terminated

---

# Core Concepts

## Student
A learner enrolled under an institution and mapped to an academic program / class / batch.

## Parent / Guardian
One or more related adult profiles responsible for the student.

## Academic Profile
The current academic mapping of the student for a given academic year.

## Sensitive Data
Some student data is sensitive and must be protected:
- Aadhaar
- PAN where applicable
- phone numbers
- address
- health notes

---

# Key Rules

- every student must belong to an institution
- campus is required when the institution has multiple campuses
- academic mapping must point to valid academic year + program + class
- student records must be auditable
- sensitive fields must be masked and permission protected
- historical academic movement must be preserved