# Library Module Screens

## Screen 1: library_dashboard.html

Purpose:
Library operations and reading overview.

Widgets:
- total catalog items
- available copies
- issued copies
- overdue copies
- reservations pending
- fines pending
- digital resource usage
- top readers
- most borrowed books
- reading engagement trend

---

## Screen 2: catalog.html

Purpose:
Catalog management and discovery.

Columns:
- ISBN
- title
- author
- category
- language
- grade band
- format
- total copies
- available copies
- status

Filters:
- title
- author
- ISBN
- subject
- category
- language
- grade band
- availability
- physical/digital

Actions:
- create catalog item
- edit
- view details
- manage copies
- activate/deactivate

---

## Screen 3: catalog_item_detail.html

Purpose:
Detailed catalog item view.

Sections:
- bibliographic details
- summary/description
- tags
- copy inventory
- issue history summary
- reservation queue
- linked digital resource
- reading intelligence signals if enabled

---

## Screen 4: copy_inventory.html

Purpose:
Manage physical copies.

Fields:
- catalog item
- copy code / barcode
- RFID tag nullable
- location
- shelf/rack
- condition
- status

Statuses:
- available
- issued
- reserved
- lost
- damaged
- maintenance

Functions:
- add copy
- edit copy
- mark lost/damaged
- move location

---

## Screen 5: issue_return.html

Purpose:
Primary circulation screen.

Functions:
- search student/staff
- search book/copy
- issue book
- return book
- renew issue
- calculate overdue and fines
- print or send receipt/confirmation if enabled

Fields:
- borrower
- borrower type
- copy code
- issue date
- due date
- return date
- fine summary

---

## Screen 6: reservations.html

Purpose:
Manage reservation queue.

Functions:
- create reservation
- cancel reservation
- allocate returned copy
- notify next borrower

Columns:
- borrower
- catalog item
- reservation date
- queue status
- expiry date

---

## Screen 7: fines_policies.html

Purpose:
Manage overdue and fine policies.

Functions:
- define grace period
- define fine per day
- define max issue count by role
- define loan duration by role/category
- define renewal limits
- define exemption rules

---

## Screen 8: digital_library.html

Purpose:
Browse and manage digital resources.

Functions:
- upload/link digital content
- classify resources
- set access scope
- preview/open digital resource
- assign to LMS/reading journeys if enabled

---

## Screen 9: reading_progress.html

Purpose:
Track reading activity and progress.

Functions:
- view student reading sessions
- track book completion
- track reading streaks
- track reading level indicators if enabled
- link to vocabulary and reading analytics

---

## Screen 10: reading_recommendations.html

Purpose:
Recommend books and reading materials.

Functions:
- show recommendations by grade/level/interests
- AI-assisted recommendations where enabled
- assign book challenge / reading challenge
- tag recommended lists

---

## Screen 11: library_reports.html

Purpose:
Reports and exports.

Reports:
- issue register
- overdue report
- fine report
- reservation report
- inventory status report
- most borrowed books
- reading activity report
- reading engagement by class/grade