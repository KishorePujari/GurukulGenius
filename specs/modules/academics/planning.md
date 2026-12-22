# Academic planning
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
