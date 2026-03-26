# Students Module Screens

## Screen 1: Student List

Purpose:
View and search students.

Access:
- company roles
- chairman/founder
- super admin
- campus admin
- principal
- teacher (filtered to assigned classes)
- selected operational roles in limited mode

Columns:
- photo
- admission number
- name
- program/course
- class/section/batch
- campus
- status
- parent name / primary contact
- active academic year

Filters:
- institution (hidden when only one institution available)
- campus
- academic year
- program/course
- class/section
- status
- transport enabled
- hostel enabled
- fee due status
- search by name/admission no/mobile

Actions:
- create student
- view profile
- edit
- promote
- transfer
- generate TC
- import
- export

Views:
- table view
- gallery/card view
- compact mobile list

---

## Screen 2: Student Create / Admission Intake

Purpose:
Create student from direct admission or enquiry conversion.

Access:
- super admin
- campus admin
- admission operators (if configured)

Sections:
1. basic profile
2. academic mapping
3. parent and guardian details (embedded)
4. address
5. government IDs / sensitive details
6. health
7. documents
8. transport / hostel options
9. billing links

Field behavior:
- field visibility/required/editability comes from effective policy
- software default can be overridden by institution
- institution can be overridden by board mapping

Core fields:
- admission number
- first name
- middle name
- last name
- gender
- date of birth
- blood group
- student photo
- institution
- campus
- academic year
- program/course
- class/section/batch
- date of admission
- board
- category/quota if used
- previous school/institution

Actions:
- save draft
- submit admission
- create parent accounts
- upload documents

---

## Screen 3: Student Profile

Purpose:
View full student record.

Sections:
- profile summary
- academic mapping
- parent/guardian details
- contact/address
- health summary
- behavior/discipline
- transport/hostel
- documents
- lifecycle timeline
- linked dashboards (attendance/fees/exams)

Actions:
- edit
- add note
- upload document
- generate ID card
- open linked modules

---

## Screen 4: Student Edit

Purpose:
Update editable student details.

Rules:
- all field editability must follow effective policy
- sensitive field updates require audit
- academic remapping requires valid references
- some fields may be locked after admission confirmation

---

## Screen 5: Student Health Record

Purpose:
Store and review health information.

---

## Screen 6: Student Behavior / Discipline / Achievement

Purpose:
Track behavior notes, incidents, recognitions, and achievements.

---

## Screen 7: Student Documents

Purpose:
Manage uploaded documents and verification status.

Actions:
- upload
- verify
- reject
- replace
- download

---

## Screen 8: Promotion / Academic Transition

Purpose:
Promote students into next academic structure.

---

## Screen 9: Transfer / TC / Migration

Purpose:
Handle student movement out of current academic setup.

---

## Screen 10: Student Import / Bulk Upload

Purpose:
High-volume student creation via controlled import.

---

## Screen 11: Student Field Policy (Software Level)

Purpose:
Define global default visibility/required/editability/validation for student form fields across product.

Access:
- company roles only

Rules:
- applies as baseline for all institutions
- supports board-aware policy templates
- audited changes

---

## Screen 12: Student Field Policy (Institution Level Override)

Purpose:
Override software-level student field policy for one institution.

Access:
- company roles
- institution high-admin roles (as configured)

Rules:
- selector behavior: if user has one institution, auto-select and hide institution picker
- effective policy precedence remains software -> institution -> board
- only override-enabled fields can be changed
- audited changes
