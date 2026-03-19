# Store Management Module — Page Bindings

## Capability
STORE

---

## Page: Store Dashboard

route: /store

view_feature: store.view

navigation:
- group: Operations
- label: Store

actions:
- view_pending_items → store.view → show
- open_distribution → store.distribute → hide
- open_inventory → store.inventory → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- STORE_STAFF → full
- VENDOR → partial
- PARENT → none

mobile:
- visible: true
- bottom_candidate: false
- more_group: Records

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show pending store items"
- "Which students still need uniforms?"
- "Show stock summary"

---

## Page: Product Catalog

route: /store/catalog

view_feature: store.view

navigation:
- group: Operations
- label: Store Catalog

actions:
- add_product → store.create → hide
- edit_product → store.update → hide
- delete_product → store.delete → hide
- manage_variants → store.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- STORE_STAFF → partial
- VENDOR → none
- PARENT → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show catalog"
- "Which products belong to Class 5?"
- "Show uniform variants"

---

## Page: Kit Builder

route: /store/kits

view_feature: store.manage

navigation:
- group: Operations
- label: Kits

actions:
- create_kit → store.manage → show
- edit_kit → store.manage → show
- assign_kit_to_class → store.assign → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- STORE_STAFF → none
- VENDOR → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show kits for this class"
- "How do I assign a book kit?"

---

## Page: Student Allocation

route: /store/allocations

view_feature: store.assign

navigation:
- group: Operations
- label: Student Allocations

actions:
- assign_items → store.assign → show
- bulk_assign → store.assign → show
- remove_assignment → store.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- STORE_STAFF → partial
- VENDOR → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show pending allocations"
- "Assign items to Class 3"

---

## Page: Distribution

route: /store/distribution

view_feature: store.distribute

navigation:
- group: Operations
- label: Distribution
- type: root_action for STORE_STAFF

actions:
- mark_distributed → store.distribute → show
- mark_partial → store.distribute → show
- add_distribution_note → store.distribute → show
- update_pending_status → store.distribute → show

roles:
- STORE_STAFF → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- VENDOR → full but restricted scope
- PARENT → none

mobile:
- visible: true
- bottom_candidate: true for STORE_STAFF
- more_group: Work

demo:
- visible: true
- interactive: true
- write_blocked: true
- message_on_write: "Demo mode: distribution changes are not saved."

guru:
- "Show students pending books"
- "Which items are distributed today?"
- "Show partial distributions"

data_scope:
- institution: required
- campus: optional
- vendor_scope: assigned students only for external vendor

---

## Page: Inventory

route: /store/inventory

view_feature: store.inventory

navigation:
- group: Operations
- label: Inventory

actions:
- stock_in → store.inventory → hide
- stock_out_adjustment → store.inventory → hide
- update_reorder_level → store.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- STORE_STAFF → full
- VENDOR → none unless hybrid policy allows view

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show low stock items"
- "Which products need reorder?"

---

## Page: Vendor Portal

route: /store/vendor

view_feature: store.vendor_view

navigation:
- appears_in_sidebar: true for VENDOR role only
- group: Operations
- label: Vendor Distribution

actions:
- mark_vendor_distribution → store.distribute → show
- view_student_pending → store.vendor_view → show
- edit_catalog → store.manage → hide
- edit_inventory → store.inventory → hide

roles:
- VENDOR → full within restricted scope
- SUPER_ADMIN → view
- CAMPUS_ADMIN → view
- STORE_STAFF → optional view

mobile:
- visible: true
- bottom_candidate: false
- more_group: Work

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show my assigned students"
- "Show pending vendor distributions"

data_scope:
- vendor sees only assigned students/items
- no unrestricted student access

---

## Page: Parent Store View

route: /store/parent

view_feature: store.parent_view

navigation:
- group: Parent Services
- label: Store / Distribution Status

actions:
- view_pending_items → store.parent_view → show
- request_help → store.parent_view → show
- acknowledge_received → store.parent_view → optional/hide unless enabled

roles:
- PARENT → full for own ward only
- STUDENT → optional view if institution wants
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
- "Show pending uniform items"
- "What is still pending for my child?"

---

## Page: Store Reports

route: /store/reports

view_feature: store.report

navigation:
- group: Reports
- label: Store Reports

actions:
- export_report → store.export → hide
- view_pending_report → store.report → show
- view_completion_report → store.report → show
- view_stock_report → store.report → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- STORE_STAFF → partial
- VENDOR → limited if explicitly allowed

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show pending distribution report"
- "Which class has maximum pending items?"

---

## Page: Store Settings

route: /store/settings

view_feature: store.settings

navigation:
- group: Settings
- label: Store Settings
- type: settings

actions:
- update_store_mode → store.settings → hide
- update_vendor_rules → store.settings → hide
- update_notification_rules → store.settings → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- STORE_STAFF → none
- VENDOR → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Explain store settings"
- "How does internal vs vendor mode work?"