# Assets & Inventory Module — Page Bindings

## Capability
ASSETS_INVENTORY

---

## Page: Assets Dashboard

route: /assets

view_feature: assets.view

navigation:
- group: Operations
- label: Assets & Inventory

actions:
- open_purchase_requests → assets.procurement.view → show
- open_stock → assets.inventory.view → show
- open_maintenance → assets.maintenance.view → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- ASSET_MANAGER → full
- PRINCIPAL → partial
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show asset summary"
- "Which assets need maintenance?"
- "Show low stock items"

---

## Page: Asset Register

route: /assets/register

view_feature: assets.view

navigation:
- group: Operations
- label: Asset Register

actions:
- add_asset → assets.manage → hide
- edit_asset → assets.manage → hide
- retire_asset → assets.manage → hide
- assign_asset → assets.assign → hide

roles:
- ASSET_MANAGER → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → partial

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show all assets"
- "Which assets are assigned to staff?"

---

## Page: Purchase Requests

route: /assets/purchase-requests

view_feature: assets.procurement.view

navigation:
- group: Operations
- label: Purchase Requests

actions:
- create_request → assets.procurement.manage → hide
- approve_request → assets.procurement.approve → hide
- reject_request → assets.procurement.approve → hide
- convert_to_po → assets.procurement.manage → hide

roles:
- ASSET_MANAGER → full
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- PRINCIPAL → partial
- TEACHER → partial create if allowed

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show pending purchase requests"
- "Which requests are awaiting approval?"

---

## Page: Purchase Orders / Procurement

route: /assets/procurement

view_feature: assets.procurement.view

navigation:
- group: Operations
- label: Procurement

actions:
- create_po → assets.procurement.manage → hide
- receive_goods → assets.inventory.manage → hide
- record_purchase_return → assets.inventory.manage → hide

roles:
- ASSET_MANAGER → full
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- FINANCE → partial

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show purchase orders"
- "Which POs are pending receipt?"

---

## Page: Inventory Stock

route: /assets/inventory

view_feature: assets.inventory.view

navigation:
- group: Operations
- label: Inventory Stock

actions:
- stock_adjustment → assets.inventory.manage → hide
- material_issue → assets.inventory.manage → hide
- material_return → assets.inventory.manage → hide

roles:
- ASSET_MANAGER → full
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- STORE_STAFF → partial if shared inventory model
- PRINCIPAL → partial

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show low stock items"
- "Which inventory items need reorder?"

---

## Page: Maintenance

route: /assets/maintenance

view_feature: assets.maintenance.view

navigation:
- group: Operations
- label: Maintenance

actions:
- create_maintenance_ticket → assets.maintenance.manage → hide
- close_maintenance_ticket → assets.maintenance.manage → hide
- assign_maintenance → assets.maintenance.manage → hide

roles:
- ASSET_MANAGER → full
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- PRINCIPAL → partial

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show maintenance issues"
- "Which assets need repair?"

---

## Page: Asset Settings

route: /assets/settings

view_feature: assets.settings

navigation:
- group: Settings
- label: Asset Settings
- type: settings

actions:
- update_category_rules → assets.settings → hide
- update_stock_policies → assets.settings → hide
- update_assignment_rules → assets.settings → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- ASSET_MANAGER → partial
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Explain asset settings"
- "How do stock policies work?"

---

## Page: Asset Reports

route: /assets/reports

view_feature: assets.report

navigation:
- group: Reports
- label: Asset Reports

actions:
- export_report → assets.export → hide
- view_stock_report → assets.report → show
- view_maintenance_report → assets.report → show
- view_procurement_report → assets.report → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- ASSET_MANAGER → full
- PRINCIPAL → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show asset report"
- "Which categories cost the most?"