# Daily work (78-81)

Use existing schedules, lessons, role layouts, pins and task state. No additional persistence.
Dashboard landing and homework lookups include today's own periods only for a uniquely
linked active teacher with the relevant timetable or planning access. Filter by authorized
campus, school and academic year. Use school-local dates (Asia/Kolkata), published working
day overrides and substitutions. Completed topics require planning access. Never publish
automatically. Manual filters take priority, editing and private draft restore remain separate.

Tasks combines role shortcuts, today's work and pending review destinations. Counts are
informational; use existing review APIs and checks, never generic task completion for approvals.
Personal task controls remain separate. Keep mobile actions keyboard accessible and labelled,
respect reduced motion and reuse theme colours. Verify denied roles, substitutions, calendar
changes, profile switches, mobile and desktop, required alerts and optional saves.

## Phase 83: daily focus

Use the same landing response and content in Classic and Wow, light and dark.
No new tables or endpoints. POST /v1/dashboard/landing additionally returns
serverTime (ISO), optional period course, section and subject labels, end and room.
Only resolve labels for the teacher's own periods in the selected school, campus
and year. Never infer attendance, missing homework or a trip start time from a timetable.

Show a school-time greeting, current or next class, time remaining and permitted
attendance/homework actions. Recompute from the server clock locally each minute
while visible, refresh on a school date change and reload on context change.
Refresh manually for same-day timetable edits. Use widget summaries for upcoming
homework, overdue invoices/loans, assigned trips, lesson progress and unread alerts.
For authorized workflow shortcuts, data.approvals.count covers pending qualification
and experience changes in that campus (30 second summary cache), not leave approvals.
Open the existing review screen; never approve from the summary. Hide unavailable
links and distinguish zero counts from missing data. No personal data in URLs
beyond the existing scoped action parameters.
