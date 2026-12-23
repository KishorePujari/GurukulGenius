# Academic planning
## Phase 59: continuity
Academic Planning > Continuity is for managers and assigned teaching staff.
POST /v1/planning/miss (id, version, reason), recover (id, version, teacher,
day, period, activity), and checkpoint (id, version, assessed, support, note)
use the same scoped context and permissions as lesson changes. List includes
staff-only missed reasons, compensatory lesson links and learning checks.
Overdue means not yet recorded, not proof of absence. Past cancellations
may also be recovered. Review the published timetable and substitutions;
schedule additional teaching via an available subject period, without changing
the published timetable. Only completed teaching contributes to coverage.

Migration 165 adds a scoped link to the original lesson, one live recovery
per original, and append-only aggregate checks for completed lessons.
Show remaining and unplanned periods, late units, unresolved misses and
the latest assessed/support counts. No individual performance inference.
Verify isolation, version checks, cancelled recovery retry, duplicate prevention,
gap history and complete-only credit. Never disclose checks to families.
Operations > Academic Planning; teachers and families get a direct entry.
ACADEMIC_PLANNING controls planning.view, planning.manage (syllabus and campus
oversight), planning.teach (assigned classes only). Family views are read-only
and restricted to published units of the selected linked student's section.
Demo writes are blocked.

POST /v1/planning/{schools,wards,options,list,unit,publish,remove,lesson,complete,cancel}
uses a bearer session. List and changes use institutionId, campusId and yearId.
Changes include section and subject. Draft units can be edited or removed;
publish freezes the target and date. A lesson represents one period, linked
to the assigned staff member. Respect published timetable dates and cover;
allow manual planning without a published pattern. Record actual teaching
with a reflection or cancel a missed lesson and replan. No future completions.

planning_units and planning_lessons include scope and version. Audit mutations.
Coverage = sum of completed periods capped per published unit / total target.
Teacher progress counts planned, completed and overdue lessons separately.
Never expose staff reflections or draft titles to families. Test tenant scope,
teacher identity, time bounds, duplicate periods and stale transitions.
