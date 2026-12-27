# Academic calendar and timetable

## MVP-27: Calendar exceptions

Calendar uses TIMETABLE and timetable.view; Manage Calendar uses timetable.manage.
The existing timetable save/publish actions accept an optional calendar flag for
notification routing. Events may specify section UUIDs, a Working cutoff (HH:mm),
Holiday category Emergency or Event category Exam, PTM, Sports or School event.
Informational events never change working status. Emergency closures take precedence,
then section rules, campus exceptions and finally weekly days. Reject overlapping
overrides of equal precedence for the same scope. Only fully contained lessons run.

Migration 232 projects campus closing times and sparse school_section_days on
publication, scoped by institution, campus, academic year, date and section.
Family calendar reads filter events by linked student and return a selection
fingerprint to echo with the next revision; a changed association resets the baseline.
Offline upcoming events use the same student scope. Management requires connectivity.

JSON export contains dates and scope, not timetable slots or people. Copy/import
previews additions before editing the current draft. Never copy section entries
between campuses or years. Rollover offsets calendar years from term start and
skips emergencies, generated working Saturdays, invalid dates and conflicts.
Each destination requires its own normal version-checked save and publication.

## MVP-15A: Employee availability

Only Staff Management edits availability. Manager reads include recurring
windows in teacherLimits. Generate, recommend, save and publish retain the
stored draft's teachingHours when omitted and reject mismatched arrays.
Migration 220 exposes legacy active-year draft windows by employee, without
merging them into recurring policy. The teacherHours response includes
restrictions grouped by yearId and draft version. Optional change.restrictions
contains only changed groups with yearId, version and windows (days, start,
end, from, to). Empty windows remove that year's additional restriction.
The API supplies employee and window IDs, checks both versions and saves
the policy and affected drafts atomically. Published snapshots stay intact.

## MVP-15: Assignment and workload review

Classes & Sections, Campus Management and Manage Timetable use one editor.
GET /v1/academics/section-assignments/composer reads the institution and
campus-scoped section. Migration 219 includes legacy HR duties without
duplicating mirrored roles. POST the same path with /upsert, partial=true
and only changed assignments. Supply expectedId (null for an empty slot),
softwareRoleId, institutionSubjectId for subject roles, staffId (omit to
clear), optional validFrom, validTo and remarks. Writes require academics.manage,
lock the section, validate active campus teachers and audit changes. The old
two-role endpoint remains available without replacing other roles.

Manager timetable reads return teacherLimits (daily, weekly, needsHours).
The review counts weekly Lesson slots, excluding breaks, assemblies and
dated cover. It uses configured period targets and the stricter of campus
and personal limits. The full calendar and travel checks still run separately
when generating and validating a timetable. Assignment edits never publish.

## MVP-14: Staff-owned recurring hours

Migration 217 keys teacher_availability by institution, campus and staff.
POST /v1/timetable/teacherHours uses the existing bearer transport, TIMETABLE
and timetable.manage. Send institutionId, campusId, teacher and manage=true.
Omit change to read; change={version,policy} replaces one record under the
institution lock. Version zero creates. Reopen on conflict. Writes are audited.
Only active teaching employees at their primary or assigned campus qualify.
Staff Management owns the editor; the weekly editor reads its data. No year
identifier is required. Times are local HH:mm. Windows are a union; intersect
with year-specific hours, campus limits, leave and dated restrictions. Visiting
staff with neither recurring nor dated windows are unavailable. Never copy
private staff policies to family dashboards or published schedule snapshots.

Migration 218 adds optional timetable_target to existing subject mappings.
Mapping updates accept targets keyed by mapped subject UUID; omit to preserve,
null clears. Generator settings override defaults per section. Paired targets
use adjacent periods in the same room. A gap ends a consecutive teaching run.
Weekly limits use Monday through Sunday. Cross-campus load estimates use peak
external counts, and publishing rechecks actual dates. Teacher preferences are
soft. Course targets guide generation, not a ban on manual adjustments.
Weekly preview is non-persistent. Regeneration keeps locked and covered
lessons. Dated Working overrides support alternate Saturdays without a second
calendar. Published revisions stay unchanged until an explicit publish.

## MVP-12D: Teaching hours

Manage Timetable and Substitutions consume read-only plan.teachingHours in
academic_schedules and published revisions. Each entry has a UUID id, campus
teacher UUID, inclusive from/to ISO dates, actual weekdays (0 Sunday to 6
Saturday) and local start/end HH:mm. No rules for a teacher means unrestricted
hours. Otherwise only the union of that teacher's windows is available. Leave
and unavailability override windows. A lesson must fit entirely, including on
make-up days. Generation checks every occurrence. Dated cover uses the actual
date. Review conflicts before publication. No HR employment type implies hours.

## Phase 73: School calendar

Use the existing scoped calendar and timetable permissions, editor, read,
calendar delta and publication APIs. Working exceptions may specify pattern
(0 Sunday through 6 Saturday); otherwise use the actual weekday. Event is
informational and may overlap a closure. Holiday and Vacation close attendance.
Show draft annual impact and published monthly totals. Revalidate cover and
lesson conflicts with the effective weekday. Migration 179 projects published
days by institution, campus, year and date for attendance compliance. No draft
projection or retrospective rewriting of marked sessions. Test draft isolation,
make-up days, closures, informational events, published revisions and overlap.

## Phase 58: teacher substitution
Teacher Substitutions > Find cover. POST /v1/timetable/recommend with the
manager context, draft, version and inclusive from/to (up to 31 days).
Require TIMETABLE and timetable.manage. Preview only: use effective working
lessons, approved leave, unavailable windows and published external commitments.
Preserve available cover. Rank same-subject teachers first and distribute work
within daily and Monday-Sunday limits from saved settings (default 6/25).
Report gaps, allow manual correction and revalidate before publishing.

Migration 164 registers TIMETABLE_COVER. On publish, compare previous and
new dated cover; enqueue one preference-aware system notice per affected
teacher profile in the publication transaction. No leave details, student data
or profile identifiers in message text. Existing audit and revision history
record changes. Verify replacements, removals, workload limits, isolation,
draft silence and no duplicate alerts on unchanged publication.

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
