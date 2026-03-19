# Attendance Module — Page Bindings

## Capability
ATTENDANCE

---

## Page: Take Attendance

route: /attendance/take

view_feature: attendance.mark

navigation:
- root action for Teacher

actions:
- mark → attendance.mark
- edit → attendance.update
- finalize → attendance.manage

roles:
- TEACHER → full
- ADMIN → full
- PARENT → none

demo:
- interactive: true
- write_blocked: true

guru:
- "Mark all present"
- "Show absentees"

---

## Page: Attendance Review

route: /attendance/review

view_feature: attendance.view

navigation:
- group: Attendance

---

## Page: Attendance Dashboard

route: /attendance/dashboard

view_feature: attendance.report

roles:
- ADMIN → full
- TEACHER → partial

---

## Page: Attendance Settings

route: /attendance/settings

view_feature: attendance.settings

navigation:
- group: Settings