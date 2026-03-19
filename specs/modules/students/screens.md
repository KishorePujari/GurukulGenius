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
- institution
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
Create student from direct admission or convert enquiry.

Access:
- super admin
- campus admin
- admission operators (if such role exists)

Sections:
1. Basic profile
2. Academic mapping
3. Parent/guardian details 
    - When we add parent or guardians we create users with therir mobile number and the default first time login password is need to configured at institute level configuration.
    - the role would be PARENT
4. Address
5. Government IDs / sensitive details
6. Health
7. Documents
8. Transport/hostel options
9. Billing links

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

Access:
- role-dependent sections

Sections:
- profile summary
- academic mapping
- parent/guardian mapping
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

Fields:
- all permitted profile fields
- protected fields gated by permission

Rules:
- sensitive field updates require audit
- academic remapping requires valid references
- some fields may be locked after admission confirmation

---

## Screen 5: Parent / Guardian Mapping

Purpose:
Manage related parent and guardian profiles.

Access:
- super admin
- campus admin
- principal (view mostly)
- admission workflow

Fields:
- parent type (father/mother/guardian/other)
- existing account link or create new
- name
- relationship
- mobile
- email
- occupation
- billing responsibility
- emergency contact flag
- pickup authorization flag

Actions:
- link existing
- create new
- set primary parent
- set emergency contact
- deactivate relationship

---

## Screen 6: Student Health Record

Purpose:
Store and review health-related information.

Fields:
- blood group
- allergies
- chronic conditions
- medication notes
- immunization summary
- emergency medical notes
- physician/contact info if needed

Access:
- super admin
- campus admin
- principal
- health officer / nurse role if available
- limited view for teachers if permitted

Rules:
- sensitive access audited
- role-limited visibility

---

## Screen 7: Student Behavior / Discipline / Achievement

Purpose:
Track behavioral notes, incidents, recognitions, achievements.

Fields:
- category
- date
- note
- severity
- entered by
- action taken
- follow-up date
- positive achievement type

Access:
- principal
- campus admin
- class teacher where permitted
- counselor if applicable

---

## Screen 8: Student Documents

Purpose:
Manage uploaded documents and verification status.

Documents examples:
- Aadhaar copy
- birth certificate
- transfer certificate
- marksheets
- caste/income certificate
- passport photo
- medical documents

Fields:
- document type
- file
- status
- verified by
- verified at
- remarks

Actions:
- upload
- verify
- reject
- replace
- download

---

## Screen 9: Promotion / Academic Transition

Purpose:
Promote students into next academic structure.

Access:
- super admin
- campus admin
- principal

Functions:
- bulk promotion
- map to next academic year
- change class/section/program
- hold back / detain
- generate promotion summary

---

## Screen 10: Transfer / TC / Migration

Purpose:
Handle student movement out of current academic setup.

Access:
- super admin
- campus admin
- principal

Functions:
- transfer to another campus
- internal movement
- generate TC
- capture leaving date
- capture reason
- OTP validation if enabled
- record document handover

---

## Screen 11: Student Import / Bulk Upload

Purpose:
Bulk onboard students.

Functions:
- upload file
- map columns
- validate duplicates
- preview errors
- import valid rows
- create/update parent mappings if allowed

---

## Screen 12: Student Dashboard / Summary

Purpose:
Quick metrics and counts.

Widgets:
- total active students
- by campus
- by class/program
- admission trend
- transfer out count
- TC pending
- documents pending verification
- health alerts
- low attendance / fee due linked indicators