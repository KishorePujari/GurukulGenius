# Students Module Roles and Permissions

## Company Roles

### COMPANY_CEO
Can:
- view all institutions' student records
- support onboarding and data review
- perform cross-institution diagnostics where authorized

### COMPANY_ASSOCIATE
Can:
- view institutions under support scope
- assist in setup and migration

---

## Institution Roles

### CHAIRMAN_FOUNDER
Can:
- view student summaries and institutional student analytics
- review high-level student reports
- view lifecycle counts

### SUPER_ADMIN
Can:
- create students
- edit students
- map academic assignments
- manage parent/guardian links
- manage documents
- promote / transfer / TC / deactivate
- import student data
- view full student list
- access sensitive fields where permitted

### CAMPUS_ADMIN
Can:
- create/edit students within campus scope
- map students to classes
- manage transfers within campus scope where allowed
- view and update operational student details

### PRINCIPAL
Can:
- view student profiles
- manage academic mapping
- review discipline and health summaries
- approve some student lifecycle changes if policy requires

---

## Academic Roles

### TEACHER
Can:
- view assigned class students
- view student profile summary
- view parent contacts where permitted
- add behavior notes where permitted
- view attendance/academic-linked student details

Cannot:
- create student records
- edit protected identity fields
- perform TC / termination

---

## Parent / Student Roles

### PARENT
Can:
- view own ward profile
- update selected personal/contact details if institution allows
- upload some documents if workflow supports it
- request TC / leave / profile correction if enabled

### STUDENT
Can:
- view own profile
- view academic mapping and progress
- update selected personal details if allowed

---

## Operational Roles

### FEE_COLLECTOR
Can:
- view billing-related student information
- view parent billing relationships

### TRANSPORT/SECURITY/HOSTEL roles
Can:
- view limited operational student identity data relevant to their module only

---

# Suggested Permission Codes

students.view
students.create
students.update
students.sensitive.view
students.documents.manage
students.health.manage
students.behavior.manage
students.promote
students.transfer
students.tc.generate
students.import
students.parent.link.manage
students.guardian.link.manage