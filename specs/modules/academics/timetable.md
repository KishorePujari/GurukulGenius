# Academic calendar and timetable

## Phase 57: automatic allocation
Manage Timetable > Generate weekly timetable. POST /v1/timetable/generate takes
the manager context, version, working plan and generator settings. Return proposed
lessons, campus weekly teaching loads, unmet targets and publication issues.
Require timetable.manage and TIMETABLE for this campus. No publication or
schedule writes on preview. Apply locally, then use versioned save/publish.
Migration 163 stores settings on academic_schedules, not in family snapshots.

Keep existing periods and count them towards weekly section/subject targets.
Allocate constrained subjects first, spreading lessons over working days. Use
assigned teachers only and a named room pool. Respect campus weekly/daily
period limits for new lessons. Avoid dated absence and published cross-campus
conflicts. Report partial solutions; this is not an optimality guarantee.
Verify conflict handling, isolation, workload distribution, retries, and manual
editing before independent publication.

Root: My Timetable and Academic Calendar require timetable.view. Operations:
Manage Academic Calendar, Manage Timetable and Teacher Substitutions require
timetable.manage. All require TIMETABLE. Exams are independent.

POST /v1/timetable/{schools,wards,options,read,save,publish} uses a bearer session and
explicit institution, campus and academic year for schedule actions. Read takes
a starting date and optional linked student ID. Manager mode includes the draft,
lookups and recent publications. Save and publish use a version check. Publication
revalidates the complete campus schedule and preserves the old snapshots.

Each academic year has a weekly pattern, dated calendar exceptions, lesson and
non-teaching blocks, dated cover assignments and teacher unavailability. A working
exception runs that weekday's pattern. Holidays and vacations suppress lessons.
Check class, staff and room overlap, active mappings, campus access, leave and
dated cover. Families only receive their linked section; teachers see their own
effective periods. Attendance uses the published calendar, never the draft.
Publish notifications use existing communication permissions and preferences.

POST /v1/timetable/calendar uses the same scope and access checks as read with
manage=false and optional since (last published version, default zero). The
result is reset, unchanged, or delta with changed events, removed IDs and the
current working days. No revisions, drafts, lessons or homework are returned.
Month navigation is local. The last published calendar can be displayed read-only
for 30 minutes from validation, in the same tab/session, after a network failure.
IndexedDB stores encrypted snapshots scoped to API, session, profile, ward,
institution, campus and year. No offline permissions or writes. A denial clears
the local copy. Demo sessions do not persist snapshots. Hosted offline reload
requires a secure context and successful installation of the static worker.
