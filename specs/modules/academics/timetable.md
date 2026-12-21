# Academic calendar and timetable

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
