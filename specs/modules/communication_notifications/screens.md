# Communication & Notifications Module — Screens

## Implemented screens
- `notifications_communication.html`: Alerts opens on Pending (unread or requiring action). All and Read cover active threads; Archived opens from All. Read receipts do not submit responses.
- `?view=messages`: parent and teacher conversations. Personal Settings links to the same campus message preferences.
- `?view=manage`: online tools only, individually gated by communication status and server permissions.
- `personal_settings.html` (notification preferences)
- `dashboard.html` + bot entry points (nudge/chat affordances)

## Current capability baseline
- Template and communication flow screens present.
- User notification preferences available.
- Reporting views available for communication status slices.

## In progress
- Full multi-channel provider callback and retry observability polish.
- Complete scenario automation (homework/circulars/sos reminders) hardening.
