# Attendance Module Screens

## Screen 1: attendance.html
Purpose:
Module entry / landing page.

Functions:
- quick links to take, review, policy, compliance, leaves, corrections, reports
- role-based shortcuts
- summary widgets if enabled

---

## Screen 2: attendance_take.html
Purpose:
Primary teacher attendance-taking surface.

Views:
- table
- gallery
- focus carousel
- seating layout (if enabled)

Core controls:
- institution/campus (role dependent)
- course/class/section
- academic year
- date
- period/session
- view switcher
- mark all present
- mark all absent
- clear all
- save / submit

Institution selector behavior:
- if user has access to only one institution, auto-select and hide institution control
- if user has access to multiple institutions, show institution selector
- API calls still pass effective institution_id in both cases

Student cards/rows show:
- photo
- roll number
- name
- leave marker
- current status
- remarks

Behavior:
- single mark
- bulk mark
- gesture-based mark where supported
- leave-aware highlighting
- progress indicator

---

## Screen 3: attendance_review.html
Purpose:
Review existing attendance in matrix/list form.

Functions:
- month review matrix
- sticky headers
- editable cells where allowed
- filter by class/section/date/period
- open correction context
- view audit markers

Institution selector behavior:
- auto-select + hide for single-institution users
- show selector for multi-institution users

---

## Screen 4: attendance_policy.html
Purpose:
Configure attendance styles and effective policy behavior.

Functions:
- daily / period / subject / mixed mode
- allowed statuses
- edit lock window
- late threshold
- auto absent rules
- leave integration rules
- attendance source configuration
- view mode defaults by device

---

## Screen 5: attendance_compliance.html
Purpose:
Review expected vs marked attendance.

Functions:
- teacher/section compliance summary
- deadline breach visibility
- missing attendance monitoring
- compare expected sessions vs marked sessions
- filter by date/scope/teacher

---

## Screen 6: attendance_leaves.html
Purpose:
Leave request intake and review.

Functions:
- parent/student leave request list
- pending / approved / rejected
- leave review by approver
- attachments
- effective date range handling
- leave reflected in attendance

---

## Screen 7: attendance_corrections.html
Purpose:
Attendance correction request and review.

Functions:
- request correction
- review correction
- old/new value visibility
- reason capture
- approver notes
- audit trail linkage

---

## Screen 8: attendance_reports.html
Purpose:
Attendance reports and exports.

Reports:
- daily register
- monthly summary
- student summary
- class summary
- compliance report
- shortage report
- period/subject report
- leave report

Exports:
- PDF
- Excel
- CSV
- configurable template outputs where enabled

---

## Screen 9: attendance_parent.html
Purpose:
Parent/ward attendance summary.

Functions:
- ward selection
- attendance percentage
- monthly calendar
- attendance trend
- subject/period breakdown where applicable
- class average comparison
- leave history
- low attendance alerts
