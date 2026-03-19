# Library Module — Page Bindings

## Capability
LIBRARY

---

## Page: Library Dashboard

route: /library

view_feature: library.view

navigation:
- group: Library
- label: Library

actions:
- open_catalog → library.view → show
- open_issue_return → library.issue.manage → hide
- open_reports → library.report.view → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- LIBRARIAN → full
- TEACHER → partial
- STUDENT → partial
- PARENT → partial
- others → none

mobile:
- visible: true
- bottom_candidate: false
- more_group: Records

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show overdue books"
- "Which books are most borrowed?"
- "Show my ward's library status"

---

## Page: Catalog

route: /library/catalog

view_feature: library.view

navigation:
- group: Library
- label: Catalog

actions:
- add_catalog_item → library.catalog.manage → hide
- edit_catalog_item → library.catalog.manage → hide
- manage_copies → library.copy.manage → hide
- view_item_detail → library.view → show

roles:
- LIBRARIAN → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- TEACHER → partial
- STUDENT → partial
- PARENT → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Find science books"
- "Show books for Grade 5"
- "Which books are available now?"

---

## Page: Catalog Item Detail

route: /library/catalog/:id

view_feature: library.view

actions:
- edit_item → library.catalog.manage → hide
- add_copy → library.copy.manage → hide
- reserve_item → library.reserve.manage → hide
- issue_item → library.issue.manage → hide

roles:
- LIBRARIAN → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- TEACHER → partial
- STUDENT → partial
- PARENT → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Explain this book"
- "Who has borrowed this book?"

---

## Page: Copy Inventory

route: /library/copies

view_feature: library.copy.manage

navigation:
- group: Library
- label: Copy Inventory

actions:
- add_copy → library.copy.manage → show
- edit_copy → library.copy.manage → show
- mark_damaged → library.copy.manage → show
- mark_lost → library.copy.manage → show

roles:
- LIBRARIAN → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- others → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show damaged books"
- "Which titles have no available copies?"

---

## Page: Issue / Return

route: /library/circulation

view_feature: library.issue.manage

navigation:
- group: Library
- label: Issue / Return
- type: root_action for LIBRARIAN

actions:
- issue_book → library.issue.manage → show
- return_book → library.return.manage → hide
- renew_issue → library.renew.manage → hide
- calculate_fine → library.fine.manage → hide

roles:
- LIBRARIAN → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- TEACHER → none
- STUDENT → none
- PARENT → none

mobile:
- visible: true
- bottom_candidate: true for LIBRARIAN
- more_group: Work

demo:
- visible: true
- interactive: true
- write_blocked: true
- message_on_write: "Demo mode: circulation changes are not saved."

guru:
- "Issue this book"
- "Show overdue returns"
- "Who needs to return books today?"

---

## Page: Reservations

route: /library/reservations

view_feature: library.reserve.manage

navigation:
- group: Library
- label: Reservations

actions:
- create_reservation → library.reserve.manage → show
- cancel_reservation → library.reserve.manage → hide
- fulfill_reservation → library.reserve.manage → hide

roles:
- LIBRARIAN → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- TEACHER → partial for self if enabled
- STUDENT → partial for self if enabled
- PARENT → view own ward if enabled

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show reservation queue"
- "Which students are waiting for this book?"

---

## Page: Fines & Policies

route: /library/fines

view_feature: library.fine.manage

navigation:
- group: Library
- label: Fines

actions:
- waive_fine → library.fine.manage → show
- update_policy → library.fine.manage → show
- export_fines → library.report.export → hide

roles:
- LIBRARIAN → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- others → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show pending fines"
- "How are library fines calculated?"

---

## Page: Digital Library

route: /library/digital

view_feature: library.digital.manage

navigation:
- group: Library
- label: Digital Library

actions:
- upload_resource → library.digital.manage → hide
- edit_resource → library.digital.manage → hide
- access_resource → library.view → show

roles:
- LIBRARIAN → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- TEACHER → partial
- STUDENT → partial
- PARENT → partial

mobile:
- visible: true
- bottom_candidate: false
- more_group: Records

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show digital resources"
- "Which digital books are available for Class 8?"

---

## Page: Reading Progress

route: /library/reading-progress

view_feature: library.reading.view

navigation:
- group: Library
- label: Reading Progress

actions:
- view_student_progress → library.reading.view → show
- assign_recommendation → library.recommendation.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → partial
- TEACHER → partial
- PARENT → view own ward
- STUDENT → view self
- LIBRARIAN → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show reading progress"
- "Which students need reading support?"

---

## Page: Library Reports

route: /library/reports

view_feature: library.report.view

navigation:
- group: Reports
- label: Library Reports

actions:
- export_report → library.report.export → hide
- view_overdue_report → library.report.view → show
- view_borrowing_report → library.report.view → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- LIBRARIAN → full
- PRINCIPAL → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show overdue report"
- "Which books are most borrowed?"