# Students Module Roles and Permissions

## Company Roles

### COMPANY_CEO
Can:
- view all institutions' student records
- manage software-level student field defaults
- perform cross-institution diagnostics

### COMPANY_ASSOCIATE
Can:
- view institutions under support scope
- assist setup and migration
- manage software-level student field defaults (if granted)

---

## Institution Roles

### CHAIRMAN_FOUNDER
Can:
- view student summaries and analytics
- review high-level student reports

### SUPER_ADMIN
Can:
- create/edit students
- map academic assignments
- manage documents
- promote / transfer / TC / deactivate
- import student data
- manage institution-level field policy overrides
- access sensitive fields where permitted

### CAMPUS_ADMIN
Can:
- create/edit students within campus scope
- map students to classes
- manage transfers within campus scope

### PRINCIPAL
Can:
- view student profiles
- manage academic mapping
- review discipline and health summaries

---

## Academic Roles

### TEACHER
Can:
- view assigned class students
- view student profile summary
- add behavior notes where permitted

Cannot:
- create student records
- edit protected identity fields
- perform TC / termination

---

## Parent / Student Roles

### PARENT
Can:
- view own ward profile
- update selected personal/contact details if allowed

### STUDENT
Can:
- view own profile
- view academic mapping and progress

---

# Suggested Permission Codes

- students.view
- students.create
- students.update
- students.manage
- students.sensitive.view
- students.documents.manage
- students.health.manage
- students.behavior.manage
- students.promote
- students.transfer
- students.transfer.approve (Super Admin only, never the requester's account).
  Both transfer operations also require students.promote. Requests are limited
  to Campus Admin and Super Admin for the active institution.
- students.tc.generate
- students.import
- students.field_policy.software.manage
- students.field_policy.institution.manage
- students.field_policy.board.manage
