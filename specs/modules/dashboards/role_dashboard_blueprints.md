# Role Dashboard Blueprints

This document defines recommended dashboard blueprints by role.

It is intended as an implementation and design guide for building premium, role-specific dashboards.

---

# 1. Chairman / Founder Dashboard

## Default Tab
Overview

## Visible Tabs
- Overview
- Academics
- Finance
- Workforce
- Operations
- Transport
- Communication
- AI Insights

## Priority Goals
- strategic overview
- exception visibility
- campus comparison
- growth monitoring
- high-risk alerts

## Recommended KPIs
- total students
- total staff
- institution attendance %
- fee collection vs target
- overdue amount
- transport incidents
- compliance score
- AI flagged risks

## Recommended Charts
- monthly growth trend
- campus comparison bar chart
- fee collection trend
- attendance trend
- AI insights summary chart

---

# 2. Super Admin Dashboard

## Default Tab
Overview or Operations

## Visible Tabs
- Overview
- Attendance
- Academics
- Finance
- Workforce
- Operations
- Transport
- Communication
- AI Insights

## Priority Goals
- setup completeness
- operational health
- pending actions
- cross-module control

## Recommended KPIs
- pending approvals
- missing mappings
- attendance completion
- invoices generated
- payroll pending
- compliance expiring
- failed notifications

---

# 3. Campus Admin Dashboard

## Default Tab
Operations

## Visible Tabs
- Overview
- Attendance
- Students
- Finance
- Workforce
- Transport
- Communication
- Compliance
- AI Insights

## Priority Goals
- campus execution
- exception handling
- quick drilldowns
- transport and safety visibility

---

# 4. Principal Dashboard

## Default Tab
Attendance or Academics

## Visible Tabs
- Overview
- Attendance
- Academics
- Teachers
- Students
- Communication
- AI Insights

## Priority Goals
- academic performance
- attendance compliance
- teacher effectiveness
- intervention support

## Recommended Widgets
- low attendance students
- weak subjects
- homework compliance
- class performance ranking
- circular acknowledgement %
- exam readiness
- academic risk list

---

# 5. Teacher Dashboard

## Default Tab
Today

## Visible Tabs
- Today
- Attendance
- Homework
- Classes
- Students
- Messages

## Priority Goals
- today’s work
- class readiness
- student support
- parent communication

## Recommended Widgets
- next class
- attendance pending
- homework pending review
- class weak students
- leave requests
- unread messages
- recommended interventions

---

# 6. Parent Dashboard

## Default Tab
Overview

## Visible Tabs
- Overview
- Attendance
- Fees
- Homework
- Timetable
- Transport
- Messages
- Progress

## Priority Goals
- child visibility
- reassurance
- dues and tasks
- progress understanding

## Recommended Widgets
- today attendance
- fee due
- homework posted
- transport status
- reading progress
- AI learning summary
- unread circulars

---

# 7. Student Dashboard

## Default Tab
Overview

## Visible Tabs
- Overview
- Attendance
- Homework
- Timetable
- Exams
- Learning
- Messages

## Priority Goals
- progress
- tasks
- encouragement
- AI tutor linkage

## Recommended Widgets
- assignments due
- attendance %
- exam reminders
- reading streak
- vocabulary growth
- learning path progress

---

# 8. Finance Dashboard

## Default Tab
Finance

## Visible Tabs
- Finance
- Tasks
- Notifications
- Guru

## Priority Goals
- collection control
- overdue prioritization
- reconciliation
- fee risk

## Recommended Widgets
- total billed
- total collected
- overdue amount
- failed payments
- fee risk AI card
- reconciliation exceptions
- reminder queue

---

# 9. HR Dashboard

## Default Tab
Workforce

## Visible Tabs
- Workforce
- Tasks
- Notifications
- Guru

## Priority Goals
- staff health
- payroll processing
- tax proof tracking
- appraisal cycle control

## Recommended Widgets
- active staff
- leave pending
- payroll pending
- tax proof pending
- appraisal progress
- contract/document expiry

---

# 10. Transport Dashboard

## Default Tab
Transport

## Visible Tabs
- Transport
- Tasks
- Notifications
- Guru

## Priority Goals
- live trip visibility
- delays
- safety
- compliance

## Recommended Widgets
- active vehicles
- live fleet map
- delayed trips
- students onboard
- expiring DL/PUC/insurance
- incidents

---

# 11. Librarian Dashboard

## Default Tab
Operations or Library

## Visible Tabs
- Overview
- Library
- Tasks
- Notifications
- Guru

## Priority Goals
- issue/return flow
- overdue monitoring
- reading engagement
- digital resource usage

---

# 12. Security Dashboard

## Default Tab
Operations or Security

## Visible Tabs
- Overview
- Security
- Visitor
- Tasks
- Notifications
- Guru

## Priority Goals
- visitor flow
- pickup approvals
- gate anomalies
- incidents and alerts

---

# 13. Blueprint Rules

- each role has a default tab
- each role sees only relevant widgets
- drilldowns should land in role-allowed screens
- AI insight cards should appear where useful, not everywhere
- parent and student dashboards must remain simpler and calmer than admin dashboards