# Library Module Roles and Permissions

## Company Roles

### COMPANY_CEO / COMPANY_ASSOCIATE
Can:
- view institution library setup and health summaries
- support onboarding and diagnostics
- review adoption metrics where authorized

Cannot:
- mutate institution library data unless explicitly granted

---

## Institution Leadership

### CHAIRMAN_FOUNDER
Can:
- view reading and library engagement dashboards
- review usage and overdue trends
- review digital library adoption

### SUPER_ADMIN
Can:
- manage catalog
- manage copies
- manage issue/return policies
- manage fines and rules
- manage digital resources
- manage reading intelligence settings where enabled
- generate reports

### CAMPUS_ADMIN
Can:
- manage campus library operations
- manage issue/return
- manage copy inventory
- review overdue/reservation queues
- review reading activity for campus scope

### PRINCIPAL / VICE_PRINCIPAL
Can:
- view library and reading dashboards
- review student reading engagement
- review overdue summaries
- review reading trend by class/grade

---

## Operational Roles

### LIBRARIAN
Can:
- manage catalog items
- manage copies/barcodes/RFID tags
- issue/return/renew books
- manage reservations
- manage fines
- manage digital library visibility where allowed
- review overdue books
- generate library reports

### TEACHER
Can:
- search catalog
- reserve books
- issue books to self if allowed
- assign reading materials if integrated with LMS
- view class reading engagement where permitted

### STUDENT
Can:
- search books
- reserve books
- view own issued books
- view due dates
- access permitted digital resources
- view reading progress and recommendations if enabled

### PARENT
Can:
- view ward library summary if enabled
- view issued books and due dates
- view reading progress / recommendations if enabled

---

# Suggested Permission Codes

library.view
library.catalog.manage
library.copy.manage
library.issue.manage
library.return.manage
library.renew.manage
library.reserve.manage
library.fine.manage
library.digital.manage
library.reading.view
library.recommendation.manage
library.report.view
library.report.export
library.parent.view