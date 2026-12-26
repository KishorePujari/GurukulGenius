# Academic year setup (Phase 56)

Institution Management > Academic Years > Set up year, or Class Sections >
Set up year. Create the later active year first.
POST /v1/academics/year-setup/{options,preview,confirm} with bearer authentication.
Options takes institutionId; preview adds campusId, source, target, teachers and fees;
confirm repeats the selection with the preview ID and confirmed=true.
Require academics.manage and ACADEMICS_MANAGEMENT in the selected campus;
fee plans also require fees.plan.manage and FEES_MANAGEMENT. Reminder settings
require fees.reminder.manage.

Plan: validate years and preview counts, shared course subjects, staff eligibility
and shifted fee dates. Recheck the same snapshot in one transaction. Copy active
offerings, section limits and optional staffing (both assignment formats), then
ordinary plans and their instalments. Staff must be active teaching staff with
ACTIVE or ON_LEAVE employment status, as required for timetable scheduling.
Retain existing empty offerings with matching
capacity. Stop on conflicts. Record preview and completion in academic_year_setups
and audit logs. One completion per campus/target. Never copy balances, invoices,
special collections or enrolments. Keep current-year switching and promotion separate.

Verify isolation, disabled permissions, stale previews, repeated confirmation,
assignment remapping and fee schedules using rollback-only synthetic data.
