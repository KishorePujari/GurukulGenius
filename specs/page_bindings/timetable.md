# Timetable Module — Page Bindings

Web: [published views and management screens](../modules/academics/screens_implemented.md).
Migration 090 and [API contract](../modules/academics/timetable.md) apply to all five screens.

## Capability
TIMETABLE

---

## Page: Timetable Dashboard

route: /timetable

view_feature: timetable.view

navigation:
- group: Academics
- label: Timetable

---

## Page: Timetable Builder

route: /timetable/builder

view_feature: timetable.manage

navigation:
- group: Settings
- label: Timetable Setup

actions:
- auto_generate → timetable.manage → show
- drag_drop → timetable.manage → show
- publish → timetable.manage → show

roles:
- ADMIN → full
- PRINCIPAL → full

---

## Page: Class Timetable

route: /timetable/class

view_feature: timetable.view

roles:
- STUDENT → view
- PARENT → view
- TEACHER → view

---

## Page: Staff Timetable

route: /timetable/staff

view_feature: timetable.view

roles:
- TEACHER → view own
- ADMIN → full

guru:
- "Show my timetable"
- "Which periods are free?"
