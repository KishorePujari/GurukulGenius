# Attendance Policies

Attendance policies define how attendance is taken.

Policies can be assigned to:

- Institution
- Campus
- Course
- Class
- Section

## Policy Fields

attendance_mode:

- daily
- period
- subject
- mixed

allowed_statuses:

- present
- absent
- late
- leave
- half_day

attendance_sources:

- manual
- RFID
- biometric
- QR
- mixed

edit_rules:

- allow_teacher_edit_until_hours
- allow_admin_edit_after_lock
- require_reason_for_edit

auto_absent_rules:

- mark_absent_after_cutoff_time
- mark_absent_if_not_marked

leave_rules:

- leave_auto_marks_attendance
- leave_requires_approval

mobile_view_mode:

- table
- gallery
- focus_carousel