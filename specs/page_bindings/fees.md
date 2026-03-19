# Fees Module — Page Bindings

## Capability
FEES

---

## Page: Fee Dashboard

route: /fees

view_feature: fees.view

navigation:
- group: Fees & Finance

---

## Page: Fee Collection

route: /fees/collect

view_feature: fees.collect

navigation:
- root action for finance/admin

actions:
- collect → fees.collect
- discount → fees.approve

---

## Page: Fee Setup

route: /fees/setup

view_feature: fees.settings

navigation:
- group: Settings

---

## Page: Reports

route: /fees/reports

view_feature: fees.report