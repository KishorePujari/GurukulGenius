# Academic planning
## Phase 66: unresolved plans
Learning > Parent meetings derives private appointment requests from
overdue open reviews and unresolved engagement escalations. See the LMS
implementation specification for participant checks, booking and commitments.
Neither meeting completion nor agreement closes an academic plan.

## Phase 65: parent engagement monitoring
Migration 171 adds indexed teacher checks, escalation and follow-up timestamps
to intervention_home. After the final family reminder, at 08:00 India time
on day five from sharing or four days after practice falls due, flag remaining
items once per plan batch. Notify current regular subject teachers with planning
and inbox access, subject to preferences. No family details in alerts.
POST /v1/planning/interventions without a student returns staff roster metrics
for open plans: current eligible parent acknowledgements vs expected, missing
links, overdue tasks, late completions and on-time completions / tasks due
before today (excluding withdrawals). Select a learner to review flagged items.
POST /v1/planning/contacted requires student, plan id and version; planning
managers and regular assigned teachers can log contact for outstanding flags.
Do not alter parent responses or scores. Test isolation, late completion,
idempotence, muted delivery and closed or withdrawn items.

## Phase 64: parent engagement
Interventions includes per-parent acknowledgement of the shared plan, a
shared home practice checklist, and feedback visible only to its author and
authorized planning staff. Students see tasks and completion, not parent notes.
POST /v1/planning/acknowledge, practiceDone and parentFeedback require a
linked PARENT, planning.view, studentId and current plan id/version. Staff
use homePractice and withdrawPractice with existing intervention write access.
Audit changes. Practice does not change assessment scores; close only when
pending tasks are complete or withdrawn.

Migration 170 stores encrypted instructions and feedback, scoped acknowledgements
and next reminder times. Reuse the notification worker and LEARNING_SUPPORT
preferences. Remind unacknowledged parents after one and four days and linked
parents on the practice deadline and three days later. Combine reminders per
plan and recipient; skip stale milestones and closed cases. Test repeat delivery,
linked-family isolation, withdrawal, completion, visibility and staff history.
## Phase 63: support automation
POST /v1/planning/balance (manager only) previews up to 50 unassigned
current cases in the selected campus/year. Confirm with the returned
fingerprint and due date. Recheck ownership, workload and version under
the institution lock. Prefer lower open counts, breaking ties by overdue
count. Never transfer an existing assignment automatically.

Migration 169 schedules work on ownership, follow-up and escalation changes.
The notification worker processes due rows each minute. Asia/Kolkata dates:
notify assignees, remind the day before and on the due day, escalate the
next day, and notify authorised campus managers on manual or automatic
escalation. Collapse missed reminder milestones after downtime. A manager
clearing an escalation acknowledges that deadline; a new date resets it.
No student details in messages. Respect feature, campus, role and preference
checks; ignore closed cases. Test repeat delivery, rescheduling, rollback,
manager-only balancing, cross-campus access and encrypted system history.
## Phase 62: Student Support
Academic Planning > Student Support spans a campus and academic year regardless
of subject selector. POST /v1/planning/supportBoard takes filter and page.
Managers see all current cases; active campus counsellors (COUNSELOR staff
designation, linked active staff profile and planning.view) see assigned cases
only. Families are excluded. POST supportCase reads the private timeline.
POST coordinate takes id, version, operation and private note. Assign/reassign
and clear escalation as manager; schedule, record follow-up and escalate as
manager or assigned counsellor. Require a due date on assignment and scheduling.
Escalation enters the manager queue; no automatic family messages. Block
closure until outstanding follow-ups and escalation are settled.

Migration 168 adds owner, next date and escalation to the existing plan and
a scoped encrypted staff-only event log. Audit reads and changes. Show open,
unassigned, overdue, escalated, reviewed and achieved totals, and score change
from baseline for reviewed plans. No review is not zero progress. Test scope,
reassignment, concurrency, confidentiality, due dates and resolution.
## Phase 61: early support review
Academic Planning > Early support compares the last 28 days (including today)
with the preceding 28, limited to the selected year, section and subject.
POST /v1/planning/risk uses the planning context and returns a staff-only
roster of explainable signals and active plan counts. Require planning.view
and planning.manage or regular assigned planning.teach. Gate source queries by
their permissions and feature switches. No family or cover-only access.
POST /v1/planning/observe adds a dated structured check-in for an enrolled
student (student, day, area, outcome). Migration 167 stores these separately
from free text. Count distinct observed days needing support, not note volume.

Compare marked attendance days excluding leave, published numeric exam papers,
graded LMS assessments, and due homework with recorded submissions. Missing
data is not zero. Prompt a review for low results or declines with sufficient
evidence. No permanent risk labels, automatic actions or parent alerts.
Reviewers can adapt suggestions in the existing intervention form before
sharing. Audit access and check-ins. Verify boundaries, limited evidence,
tenant isolation, family denial, duplicate prevention and responsive views.
## Phase 60: student interventions
Academic Planning > Interventions. POST /v1/planning/interventions reads a
current section roster for managers and regular assigned teaching staff, or
only the linked ward for a family. A selected student returns plans, lessons
and progress. LMS topic scores require separate LMS report and feature access.
Use observed gaps as well as assessment evidence. Never infer individual gaps
from class-level checkpoints.

POST /v1/planning/intervene creates a shared plan (topic, goal, baseline,
target, due); remedial schedules a guided lesson in a subject period;
review records a dated percentage and feedback, optionally completing a
session; cancelRemedial cancels a session; resolve closes a plan once the latest
check meets the target and sessions are settled. Require the selected student,
plan ID and revision for changes. All text is family-visible. Migration 166
stores encrypted details, scoped sessions and append-only progress, and
registers parent alerts. Reuse planning access, timetable validation, audit
and transactional queue. Verify scope, linked wards, opt-outs, versioning,
lesson conflicts, progress and closure in rollback-only tests.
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
