# Staff HR Screens

## Screen 1: staff_dashboard.html

Purpose:
HR and workforce summary.

Widgets:
- total active staff
- teaching vs non-teaching
- vacancies open
- interviews pending
- leave pending approval
- payroll pending / last run summary
- tax proof pending verification
- appraisal cycle progress
- resignations / transfers in progress

---

## Screen 2: staff_list.html

Purpose:
View and search staff records.

Columns:
- employee code
- photo
- name
- designation
- department
- campus
- category
- employment type
- status

Filters:
- institution (hidden when only one institution available)
- campus
- department
- designation
- category
- teaching/non-teaching
- active/inactive
- payroll enabled
- contract/permanent

Institution selector behavior:
- if user has access to one institution only, auto-select and hide institution selector
- if user has access to multiple institutions, show selector

Actions:
- create staff
- view profile
- edit
- open payroll
- open appraisal
- open tax profile
- transfer
- terminate

---

## Screen 3: staff_create_edit.html

Purpose:
Create or update staff profile.

Sections:
1. Basic profile
2. Employment details
3. Campus/department/designation
4. Qualifications
5. Contact and address
6. Sensitive/government IDs
7. Documents
8. Payroll settings summary
9. Tax setup summary
10. By default the staff is available full day, but we need an option to capture available time so that we can use this during time table creattion.

Fields include:
- employee code
- name
- gender
- date of birth
- contact details
- department
- designation
- employment type
- joining date
- reporting manager
- teaching / non-teaching
- campus assignment
- qualification
- photo

---

## Screen 4: vacancy_management.html

Purpose:
Manage open vacancies.

Functions:
- create vacancy
- define role/designation
- define campus and department
- publish/close vacancy
- track applicants

---

## Screen 5: interview_selection.html

Purpose:
Manage interview rounds and selection.

Functions:
- shortlist candidates
- schedule interview
- record feedback
- mark selected/rejected/on-hold
- convert selected candidate to staff onboarding

---

## Screen 6: staff_documents.html

Purpose:
Manage staff compliance and verification documents.

Examples:
- Aadhaar
- PAN
- appointment letter
- qualification certificates
- police verification
- medical fitness
- contract documents

Functions:
- upload
- verify
- reject
- replace
- expiry tracking

---

## Screen 7: staff_leave.html

Purpose:
Leave balances, requests, approvals.

Functions:
- self request leave
- HR/admin approval
- leave policy linkage
- leave balance display
- leave history

---

## Screen 8: payroll_configuration.html

Purpose:
Institution-level payroll configuration.

Functions:
- define salary component catalog
- define default salary structure templates
- define schedule/frequency
- define routing and publishing rules
- define statutory defaults (PF/ESI/PT/TDS)
- define old/new regime defaults
- define tax-proof windows
- define payslip publication rules

Sections:
- payroll components
- payroll schedules
- tax/statutory settings
- institution defaults
- reminder and proof deadlines

---

## Screen 9: staff_payroll_profile.html

Purpose:
Per-person payroll setup and override.

Functions:
- enable payroll for staff
- assign salary structure
- override base salary/components
- override tax applicability
- set PF/ESI/PT/TDS specifics
- hold salary if needed
- manage bank details
- salary history

---

## Screen 10: payroll_processing.html

Purpose:
Run payroll.

Functions:
- payroll preview
- run payroll
- recompute selected staff
- lock/unlock run
- publish payslips
- retry failed items
- review run errors

Views:
- payroll run summary
- per employee item list
- variance view

---

## Screen 11: payslip_center.html

Purpose:
View/publish/download payslips.

Functions:
- self-view payslip
- admin all-view
- bulk download
- bulk publish
- publish audit

---

## Screen 12: tax_profile.html

Purpose:
Manage staff tax regime and declarations.

Functions:
- select tax regime (old/new)
- view financial year profile
- edit declarations
- upload proofs
- view proof verification status
- view TDS summary

Sections:
- selected regime
- declaration summary
- proof checklist
- verification notes
- FY status

---

## Screen 13: tax_proof_review.html

Purpose:
HR/Finance verifies submitted tax proofs.

Functions:
- review proof by employee
- approve/reject proof
- enter verified amount
- add review comments
- track pending items
- lock verification after cutoff

---

## Screen 14: appraisal_cycles.html

Purpose:
Manage appraisal periods.

Functions:
- create cycle
- define participants
- assign templates
- set rating workflow
- set due dates

---

## Screen 15: appraisal_review.html

Purpose:
Record and review appraisals.

Functions:
- self review
- manager review
- final reviewer decision
- rating
- comments
- increment recommendation
- promotion recommendation

---

## Screen 16: salary_advance_loan.html

Purpose:
Manage salary advances and staff loans.

Functions:
- request
- approve/reject
- define repayment schedule
- payroll deduction linkage
- balance tracking

---

## Screen 17: transfer_termination.html

Purpose:
Manage transfer, resignation, and termination.

Functions:
- initiate transfer
- approve/reject transfer
- resignation recording
- termination recording
- final settlement trigger
- exit documentation

### Recurring teaching hours (MVP-14)

Staff details and successful teacher creation offer the shared teaching-hours
editor to authorized timetable managers. Changes are independent of HR profile
saves. See [academic timetable](../academics/timetable.md) for scope and rules.

### Employee availability (MVP-15A)

Teaching hours is the sole availability editor. Workload links open the
employee's campus-specific hours in Staff Management. Show retained year
restrictions separately from recurring windows; never promote them to
permanent hours. Keep temporary absences and cover in Substitutions.

### Employee workload (MVP-15)

Table and gallery share View Details. Mask mobile numbers in list and detail
views. For active teaching staff with a campus, timetable managers can open
Review workload in the existing timetable screen, scoped by institution,
campus and teacher. Academic assignment edits require separate permission.
