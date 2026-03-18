# Module Dependencies

This document defines module dependency relationships within the Gurukul Genius platform.

Modules must be implemented in the correct order to ensure:

- schema consistency
- tenant safety
- RBAC enforcement
- reusable master data
- proper service layering

Modules must not introduce circular dependencies.

---

# 1. Platform Foundation Modules

These modules form the core infrastructure of the system.

They must be implemented first.

## Authentication

Handles:

- login
- JWT token management
- session handling
- password reset
- OTP verification

Required by:

All modules.

---

## Institution & Campus

Defines tenant hierarchy.

Entities:

- institutions
- campuses
- academic years
- courses
- classes

Required by:

- students
- staff
- attendance
- fees
- timetable
- transport
- communication

---

## Access Control (RBAC)

Handles permissions and access management.

Entities:

- roles
- permissions
- role permissions
- institution overrides
- user overrides

Required by:

All modules that enforce access permissions.

---

# 2. Master Data Module

Provides shared catalogs used across modules.

Entities include:

- boards
- subjects
- departments
- designations
- attendance statuses
- leave types
- fee categories
- asset categories
- notification templates
- language catalogs

Required by:

- students
- staff
- attendance
- HR
- finance
- library
- transport

---

# 3. Core Identity Modules

These modules define the main people entities.

## Students

Entities:

- students
- student parents
- student health records
- student documents
- student academic profiles

Required by:

- attendance
- exams
- fees
- transport
- communication
- hostel
- library

---

## Staff

Entities:

- staff profiles
- staff employment records
- staff documents
- staff payroll profiles

Required by:

- HR
- attendance
- payroll
- timetable
- communication

---

# 4. Academic Modules

These modules manage teaching and academic operations.

## Academics

Entities:

- subjects
- course mappings
- sections
- class assignments

Required by:

- timetable
- attendance
- exams
- LMS

---

## Timetable

Entities:

- timetable periods
- class schedules
- teacher schedules

Required by:

- attendance
- parent notifications
- teacher dashboards

---

## Attendance

Entities:

- attendance policies
- attendance sessions
- attendance records
- leave requests
- attendance corrections

Required by:

- dashboards
- parent notifications
- analytics

---

## Exams

Entities:

- exams
- marks
- report cards
- grading policies

Required by:

- reporting
- analytics

---

# 5. Finance Modules

These modules manage financial operations.

## Fees

Entities:

- fee plans
- fee invoices
- fee payments
- fee adjustments

Required by:

- parent dashboards
- finance reports
- notifications

---

## Accounting

Entities:

- ledger groups
- ledger accounts
- journal entries
- income/expense tracking

Required by:

- finance dashboards
- regulatory reporting

---

# 6. Human Resource Modules

## HR & Staff Management

Entities:

- staff recruitment
- leave requests
- attendance
- staff scheduling
- termination/resignation

Required by:

- payroll
- compliance

---

## Payroll

Entities:

- salary structures
- payroll runs
- deductions
- tax declarations

Required by:

- finance reports
- compliance

---

# 7. Communication Modules

## Notifications

Entities:

- notification templates
- notification queue
- delivery logs
- reminder rules

Required by:

- attendance alerts
- homework notifications
- fee reminders
- SOS alerts

---

## Messaging

Entities:

- communication threads
- messages
- inbox records

Required by:

- teacher-parent communication
- internal messaging

---

# 8. Operational Modules

## Transport

Entities:

- vehicles
- routes
- stops
- trip logs

Required by:

- parent notifications
- safety monitoring

---

## Library

Entities:

- books
- issue records
- return records
- library membership

---

## Asset & Inventory

Entities:

- asset catalog
- purchase orders
- stock tracking

---

## Hostel

Entities:

- hostel rooms
- allocations
- hostel attendance

---

## Visitor Management

Entities:

- visitor logs
- security check-ins
- gate passes

---

# 9. Analytics & Reporting Modules

## Dashboards

Provides operational insights.

Examples:

- chairman dashboard
- principal dashboard
- teacher dashboard
- parent dashboard

Depends on:

- attendance
- fees
- academics
- HR

---

## Reports

Provides configurable report generation.

Examples:

- attendance reports
- fee reports
- academic reports
- payroll reports

Depends on:

All transactional modules.

---

# 10. AI & Smart Features

These modules use data from multiple domains.

Examples:

- academic risk detection
- attendance anomaly detection
- personalized learning recommendations
- automated chatbot assistance

Depends on:

- students
- attendance
- exams
- communication

---

# 11. Dependency Graph

High-level dependency order:

Authentication
↓
Institution & Campus
↓
RBAC
↓
Master Data
↓
Students / Staff
↓
Academics
↓
Timetable
↓
Attendance
↓
Exams
↓
Fees / Accounting
↓
HR / Payroll
↓
Communication
↓
Operational Modules
↓
Analytics / Reports
↓
AI Features

---

# 12. Non-Negotiable Rules

Modules must:

- respect tenant isolation
- enforce RBAC permissions
- use master data catalogs
- avoid circular dependencies
- document dependencies explicitly