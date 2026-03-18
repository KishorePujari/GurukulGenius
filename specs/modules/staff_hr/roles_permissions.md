# Staff HR Roles and Permissions

## Company Roles

### COMPANY_CEO / COMPANY_ASSOCIATE
Can:
- view cross-institution HR summaries
- support implementation/debugging
- review configuration quality where authorized

Cannot:
- mutate tenant HR/payroll data unless explicitly granted

---

## Institution Leadership

### CHAIRMAN_FOUNDER
Can:
- view workforce dashboards
- review payroll summaries
- review appraisal analytics
- review staffing and vacancy trends

### SUPER_ADMIN
Can:
- manage staff master
- manage recruitment workflow
- manage leave workflow
- manage institution payroll configuration
- manage staff payroll overrides
- review/process payroll
- manage appraisal setup
- review tax and compliance configuration
- manage resignations/transfers/terminations
- generate HR reports

### CAMPUS_ADMIN
Can:
- manage campus-scoped staff operations
- create/edit staff
- manage campus leave and attendance linkage
- review appraisal data
- manage limited payroll operations if policy allows
- review tax proof status if allowed

### PRINCIPAL / VICE_PRINCIPAL
Can:
- view staff profiles for academic staff
- review attendance and leave summaries
- participate in appraisal workflows
- review recruitment/interview outcomes where allowed
- recommend salary changes / increments if policy allows

---

## Operational Roles

### HR_ADMIN
Can:
- manage vacancy, interview, selection workflows
- manage staff master profiles
- manage documents and compliance
- manage leave workflows
- manage institution payroll setup
- manage employee payroll overrides
- manage appraisal cycles
- manage tax profiles and proof workflows
- process payroll where allowed
- manage resignations/transfers/terminations

### FINANCE / ACCOUNTS ROLE
Can:
- view payroll runs
- review tax and statutory calculations
- reconcile salary processing
- view/export payroll reports

---

## Staff Self-Service

### STAFF / TEACHER / OTHER EMPLOYEE
Can:
- view own profile
- update selected personal details if allowed
- submit leave requests
- view leave balances
- view payslips
- choose tax regime (if open for current FY)
- submit tax proofs
- view appraisal summary where policy allows
- request salary advance if workflow enabled

---

# Suggested Permission Codes

staff.view
staff.create
staff.update
staff.sensitive.view
staff.documents.manage
staff.recruitment.manage
staff.leave.manage
staff.attendance.view
staff.payroll.policy.manage
staff.payroll.override.manage
staff.payroll.process
staff.payroll.publish
staff.tax.manage
staff.tax.proof.review
staff.tax.self.manage
staff.appraisal.manage
staff.appraisal.review
staff.advance.manage
staff.loan.manage
staff.transfer.manage
staff.termination.manage
staff.report.view
staff.report.export
payslip.self.view
payslip.all.view
payslip.publish