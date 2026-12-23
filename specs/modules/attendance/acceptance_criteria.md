# Attendance Module Acceptance Criteria

Phase 73: GET policies/effective for a scoped section and date returns calendar
state, event labels and eligible period numbers when TIMETABLE is published.
Show closure before marking; never restrict viewing historical sessions.
Enforce the same calendar at save. Expected entries use published working days
and period counts where scheduled, with policy fallback for unscheduled sections.
Keep recorded sessions for audit. No calendar restrictions for disabled or
unpublished timetables.

The module is complete when:

1. Attendance policies can be created and updated by authorized users.
2. Effective attendance policy resolution works for configured scope.
3. Teachers can mark attendance through supported views.
4. Review matrix loads and reflects saved sessions correctly.
5. Leave requests can be submitted, reviewed, and reflected in attendance.
6. Correction requests can be raised, reviewed, and audited.
7. Compliance view shows expected vs marked attendance accurately.
8. Reports can be generated and exported.
9. Parent ward summary shows only authorized ward data.
10. All APIs enforce tenant isolation.
11. All APIs enforce RBAC permissions.
12. Edit/review actions obey policy lock rules.
13. Attendance UI works across desktop, tablet, and mobile.
14. All sensitive and correction-related actions are auditable.
15. Parent attendance summary chips show distinct status colors in all four combinations: Classic+Light, Classic+Dark, Wow+Light, Wow+Dark.
16. Parent attendance desktop layout renders `Last 4 Weeks Progress` and `Calendar` side-by-side, with `Academic Year` chart below.
17. Clicking a month on Academic Year chart shows status line details including month+year and marked/status breakdown.
