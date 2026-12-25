# Attendance UI Behavior

Installed teachers: open Dashboard or Take Attendance online to prepare assigned
classes silently. Offline, open Dashboard or Take Attendance, check the suggested
class and session, search by roll/name,
mark unmarked students present, correct exceptions and save. Approved leave is
locked. Review conflicts online in Take Attendance. Sync Center distinguishes
cached lists from pending uploads. A local save is not a school confirmation.

## Compact register (up to 760 CSS pixels)
- All sizes: honor scoped timetable links, otherwise use the unique current lesson
  or a single assigned class. Ask when classes overlap. Hide the resolved academic
  year for teachers. Never auto-submit. Reload on selection changes and confirm
  before discarding unsaved marks.
- Once daily uses session 1. Twice daily uses morning (1) or afternoon (2) at
  the policy's afternoon start (default 12:00 Asia/Kolkata), not the lesson number.
  Every period uses the timetable period. Do not switch registrations mid-edit.
- After loading, show an editable class summary, History when available, a view picker,
  counts and approved leave badges. Keep bulk actions and Save above bottom navigation.
- Changes to section, date or period require reloading before saving.

## Default Views by Device
- Desktop: table / review matrix
- Tablet: gallery-first with optional table
- Mobile: focus carousel by default

## Supported View Modes
- table
- gallery
- focus carousel
- seating layout

## Marking UX
- bulk actions supported
- leave-aware rows/cards highlighted
- progress indicator always visible
- status colors must match design system
- quick save and submit states required

## Review UX
- sticky headers in matrix
- clear editable vs locked cells
- correction indicators visible
- filters remain sticky where practical

## Parent UX
- simple summary first
- trend graph
- monthly calendar
- class-average comparison, not other student identities
- leave status visible
- ward context driven from top profile/ward switcher (no separate ward picker in page body)
- month selector + refresh in page header actions
- month selection UI must be theme-consistent in all mode/theme combinations
  - avoid browser-native month popup dependence for dark mode
  - use shell-themed controls for month/year selection
- parent/student screen remains read-only
- summary chips (Present / Absent / Late / Leave / Marked) must retain status colors in all theme+mode pairs
  - Classic + Light
  - Classic + Dark
  - Wow + Light
  - Wow + Dark

## Parent Attendance Page Notes
- `attendance_parent.html` is a dedicated parent/student view, separated from teacher/admin attendance workflows.
- Side-nav placement is root Operations `Attendance` item for parent/student roles.
- Parent screen must subscribe to `gg:ward-changed` and reload data without full page refresh.
- Calendar visual contract (all modes):
  - status legend always visible
  - calendar cells must maintain readable text contrast
  - present/absent/late/leave/not-marked colors must remain distinct in light + dark and classic + wow
- Parent desktop composition:
  - top analytics row includes `Last 4 Weeks Progress` and `Calendar` side-by-side
  - `Academic Year` chart shown below as dedicated full-width block
- `Last 4 Weeks Progress` labels use rolling date ranges (not `W1..W4`)
- Academic-year chart click behavior:
  - clicking monthly bar/hit zone surfaces status line summary
  - message includes month+year + percent + marked + per-status counts

## Required States
- loading
- empty
- no access
- error/retry
- read-only

## Institution Selector Rule
- if accessible institution count = 1, auto-select institution and hide selector
- if accessible institution count > 1, show selector and require explicit change where needed
