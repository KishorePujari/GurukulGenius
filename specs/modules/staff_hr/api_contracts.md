# Staff HR API Contracts

## Staff Excel import

Staff Management > Import Excel uses the shared /v1/people-import endpoints documented in
../students/api_contracts.md. Use kind "staff". Requires hr.manage and STAFF_MANAGEMENT.
Imports create staff, contact, employment and campus records, not payroll. Staff role
is restricted to supported invitation roles. Teaching defaults to TEACHER. Other
employees need an explicit eligible role to receive an invitation. No login grant
is made by the spreadsheet: activation requires a valid private invitation.
Use Add Staff when school policy requires additional fields or documents.
Re-import by employee code in the same primary campus. Confirm approved
line numbers as documented for students. Only first and last name and
employment type can change; role, category or mobile changes are conflicts.

Base:
`/v1/hr-staff`

Common UI rule for institution-scoped list screens:
- if only one institution is available to current user, client auto-selects and hides institution selector
- for multiple institutions, selector is shown

## Staff Master

### GET /staff
List staff.

### POST /staff
Create staff.

### GET /staff/{id}
Get staff profile.

### PUT /staff/{id}
Update staff profile.

### GET /staff/{id}/sensitive
Get sensitive staff detail.

### PUT /staff/{id}/sensitive
Update sensitive staff detail.

---

## Documents

### GET /staff/{id}/documents
List documents.

### POST /staff/{id}/documents
Upload/add document.

### PUT /staff/{id}/documents/{documentId}
Review/update document metadata.

---

## Vacancies / Recruitment

### GET /vacancies
List vacancies.

### POST /vacancies/upsert
Create or update vacancy.

### GET /interviews
List interviews.

### POST /interviews/upsert
Create or update interview record.

---

## Leave

### GET /leave-requests
List leave requests.

### POST /leave-requests/request
Create leave request.

### POST /leave-requests/review
Approve/reject leave request.

---

## Payroll Policy / Config

### GET /payroll/policies
List payroll policies.

### POST /payroll/policies/upsert
Create or update payroll policy.

### GET /payroll/policies/{id}/components
List payroll components.

### POST /payroll/policies/{id}/components/upsert
Create or update payroll component.

---

## Staff Payroll Profiles / Overrides

### GET /payroll/staff-profiles
List staff payroll profiles.

### GET /payroll/staff-profiles/{staffId}
Get staff payroll profile.

### POST /payroll/staff-profiles/{staffId}/upsert
Create or update staff payroll profile.

### POST /payroll/staff-profiles/{staffId}/overrides/upsert
Create or update payroll override.

---

## Payroll Processing

### GET /payroll/runs
List payroll runs.

### POST /payroll/runs/preview
Preview payroll run.

### POST /payroll/runs/process
Process payroll run.

### POST /payroll/runs/{runId}/publish
Publish payslips.

### POST /payroll/runs/{runId}/unlock
Unlock payroll run if allowed.

---

## Payslips

### GET /payslips/self
Get self payslips.

### GET /payslips
List payslips for authorized users.

### GET /payslips/{runItemId}
Get payslip detail.

### GET /payslips/{runItemId}/download
Download payslip.

---

## Tax Management

### GET /tax/profile/{staffId}
Get staff tax profile for FY.

### POST /tax/profile/{staffId}/upsert
Create or update tax profile.

### POST /tax/profile/{staffId}/select-regime
Select old/new regime.

### GET /tax/proofs/{staffId}
List proofs.

### POST /tax/proofs/{staffId}/submit
Submit proof.

### POST /tax/proofs/{staffId}/review
Review proof.

---

## Appraisals

### GET /appraisals/cycles
List appraisal cycles.

### POST /appraisals/cycles/upsert
Create or update appraisal cycle.

### GET /appraisals/reviews
List appraisal reviews.

### POST /appraisals/reviews/upsert
Create or update review.

### POST /appraisals/reviews/{id}/finalize
Finalize review.

---

## Advances / Loans

### GET /advances-loans
List advances/loans.

### POST /advances-loans/request
Create request.

### POST /advances-loans/review
Approve/reject request.

---

## Transfer / Termination

### POST /staff/{id}/transfer
Initiate transfer.

### POST /staff/{id}/termination
Initiate termination or resignation closure.
