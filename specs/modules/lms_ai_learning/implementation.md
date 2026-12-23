# Phase 18: Learning
LMS gates lms.view, lms.content.manage, lms.quiz.manage, lms.report.view and lms.attempt.
Staff use Operations > Learning. Teachers use their assigned section/subject only.
Student and parent screens use the active ward. Only students can submit.
Demo is read-only. All requests use bearer POST /v1/lms/:action via the tenant API.

schools, wards and options resolve context. list accepts institutionId, campusId,
yearId, section and subject. material creates text, worksheet, HTTPS document or
direct video lessons. question creates a tagged single-choice bank entry. test
takes ordered question IDs, type and optional deadline. Items start as drafts.
publish releases an immutable snapshot to the section. archive removes an
item from current assignments. open returns content or questions without keys.
complete is student self-attestation. submit accepts ordered option indices and
the prior attempt count; one graded attempt, ten practice attempts. Practice
returns feedback. Scores and completion are recorded server-side. Progress
summaries include enrolled students with no activity. Staff with lms.report.view
can call progress for a student enrolled in the selected section to review latest
scores and activity by topic. No grading writeback to exams.

Migration 123 scopes lms_questions, lms_items and lms_results by institution,
campus, year, section and subject. Unique attempt numbers reject replays.
Audit logs omit questions and responses. Test isolation, hidden drafts and
answer keys, deadlines, retry limits, completion and parent restrictions.

## Phase 19: Personalized learning

Migration 124 extends the existing LMS. Teachers with lms.quiz.manage create
Diagnostic questions for a one-attempt baseline, or build Adaptive tests from
distinct Practice prompts (1-50). Publish matching topic materials and varied
difficulty levels for better recommendations. No external model or data transfer.

Student open returns up to five questions and round (pool positions). Submit
echoes round and previous; the server recomputes under the student lock,
rejects stale rounds and stores question_indices alongside answers. Ten rounds
maximum. Weak topics first, spread across topics, unseen prompts preferred,
then nearest difficulty and least recently answered. Teacher preview shows
the pool. Only Practice and Adaptive return answer explanations.

Family list and student submit return path; staff progress returns the same
for one enrolled student. My path is read-only for linked parents. Historical
practice counts even after archival, but only live, eligible work is suggested.
Graded Assessment results never contribute. The latest diagnostic resets each
tested topic (case and whitespace normalized). Baseline covers that diagnostic;
current accuracy uses the latest answer per prompt, last ten distinct prompts.
Below 60% suggests Foundation, otherwise Standard until at least three prompts
and 80% correct suggest Advanced. Review links use matching material topics;
practice links favor adaptive pools containing the topic, not guaranteed draws.
These are study suggestions, not official grades.

## Phase 20: Learning assistant

Run a local Ollama service on the API machine (ollama serve) with gemma3:4b
installed. LMS_TUTOR_MODEL selects another installed local model. Use local
models only and disable Ollama cloud features on the host. An empty value
disables inference. Never configure a remote proxy. For unavailable, busy,
invalid or slow models the UI labels extractive recall instead of AI guidance.

Migration 125 maps lms.ai_tutor.use to LMS and STUDENT. Library > Ask tutor
opens a session for a published lesson; Back discards the conversation.
POST /v1/lms/tutor uses standard class and linked-student scope plus lesson
id, mode (Explain, Hint, Example, Practice), optional doubt (500 characters)
and followUp (800). Returns ai, steps, question, hint, solution, source excerpt
and topic statistics. No quiz, document download, external URL or media
transcription. The model sees selected text, class, topic, subject, recent
error count, mastery level and user input, not account IDs or answer keys.
AI output is unverified plain text; generated exercises are self-checked,
never written to the graded question bank or used as mastery evidence.

lms_tutor_usage records request count and last use per student and lesson.
Audit event LMS_TUTOR references the source. No stored chat text. Cooldown:
3 seconds per student/campus, two concurrent generations per API process,
45 second timeout. Verify role denial, lesson scope, fallback, follow-ups,
hint and solution disclosure and narrow-screen layout.

## Phase 21: Reading and vocabulary

Learning > Library > Add material > Reading uses lms.content.manage.
Supply passage text, a speech language and up to 30 distinct word = meaning
lines or extract up to 30 passage words with usage examples. With
lms.quiz.manage attach up to ten same-class Practice questions by ID (checks).
Immutable snapshots live in the Reading body. No PDF or link scraping.

Learning > Reading uses POST /v1/lms/journey with LMS context and passage id.
Published passages only; linked parents can review but not write. Students
with lms.attempt post /v1/lms/practise with revision and exercise: bookmark
(percent), spell (spellings in queue order), or check (choice indices in answers).
Migration 126 scopes lms_reading_progress by school, campus, year, section,
subject, student and passage. Serialize via enrollment lock, reject stale
revisions and audit writes. No raw spelling input or audio is retained.

Reading is self-reported; completion also updates normal LMS results.
Latest comprehension and spelling scores and word mastery appear in family
list and staff student progress. Spelling prioritizes misses then new words,
then developing and mastered words. Three consecutive correct spellings
per passage word establish mastery. These are ungraded activities.
Listen and repeat requires a matching installed local speech voice; there
is no pronunciation scoring. Text clues remain available without audio.
Test parent restrictions, sibling isolation, archived content, stale writes,
Unicode, queue ordering, scoring, mobile layout and unavailable voices.

## Phase 22: Life skills and holistic development

Learning > Life skills offers editable scenarios for Communication, Critical
thinking, Financial literacy, Emotional intelligence and Digital safety.
A teacher selects the class/section and subject, adapts the task for that
grade, previews a draft and publishes. No assignments are seeded automatically.

Migration 127 binds lms.life_skills.manage to LMS and adds LifeSkill items
and lms_skill_responses scoped by institution, campus, year, section, subject,
student and item. Existing LMS and academic scope checks apply to POST
/v1/lms/:action. Managers use skill (title, topic, scenario, three choices,
correct index, explanation, task, two criteria), publish, archive and pending
(first 50 current students awaiting review). Review with review (id, student)
and assess once (id, student, ratings, feedback). Each criterion uses 0 Not yet,
1 Developing or 2 Demonstrated. Staff with report access can see totals
in Progress; opening reflections also requires life skills management.

Students with lms.attempt use open then reflect (id, choice, reflection).
One response per activity; the response unlocks the decision explanation.
Submission counts as completion. Rubric scores out of four are separate
from test averages, topic mastery and exams. Linked parents see decision,
ratings and feedback, never the reflection. Reflections and feedback use
STUDENT_PII_SECRET encryption. Audit logs omit response text. Verify hidden
drafts and solutions, role restrictions, sibling isolation, duplicate and
archived submissions, rating bounds, and mobile and desktop workflows.

## Phase 23: Student portfolio and holistic development reports

Learning > Portfolio uses lms.portfolio.view under LMS. Staff select an enrolled
student. Families see the active linked student only. Managers additionally
need lms.portfolio.manage and cannot be students or parents. Add entries under
the selected subject. The author alone sees drafts and can publish or archive.
Corrections require archiving and replacing the original. No deletion or
automatic publication. Reports are live, not official exam cards.

Migration 128 adds lms_portfolio_entries keyed by institution, campus, year,
section, student and subject. Entry details are encrypted using the student
PII secret. POST /v1/lms/portfolio returns the authorized student's entries and
subject summaries; entry creates a draft with category, date (occurred),
title, description, optional next step and HTTPS evidence link. Certificate
requires issuer; reference is optional. Skill requires level. shareEntry and
archiveEntry require the entry ID and original scope. Audit reads and changes
without logging observation text. Do not use public links for private files.

Print / Save PDF includes published entries, LMS activity completion, assessment
points, completed readings, mastered word counts across passages and life
skills ratings. Only accessible subjects for the selected class and year are
included. No drafts, private reflections or official exam grades. Test teacher
assignment, linked siblings, family write denial, stale publication, invalid
links, archived entries and narrow-screen workflows.

## Phase 24: Parent-teacher engagement

### Phase 67: reminders and missed meetings
Migration 173 adds a due-work index, milestone state, missed timestamp and
replacement links. Notify participants 24 hours and one hour before booking,
and prompt the host 30 minutes after an undocumented end. Only the assigned
host may POST /v1/lms/missMeeting with id and revision after the end.
Retain the original and automatically offer a compatible future public slot
from that host exclusively to the original family. Retry if unavailable or
expired. Booking still requires parent confirmation. Surface status in
Learning > Parent meetings. Remind both on commitment due dates at 08:00
India time, escalate unfinished commitments to the teacher the next morning.
Verify privacy, duplicate work, cancellation, late notes and completed goals.

### Phase 66: intervention appointments
Migration 172 links private slots to the exact intervention and learner.
With planning.view and Academic Planning enabled in addition to existing PTM
access, GET-equivalent POST /v1/lms/meetings derives teacher requests for
open overdue reviews or unresolved family flags, excluding active bookings
and offers. Completed meetings cover flags/reviews through the meeting day;
future issues can prompt another appointment. scheduleMeeting accepts optional
plan UUID. Only that child's linked parents may see and book its offer.
Cancel or expire offers to make unresolved requests available again.
Require at least one commitment at finishMeeting; agreeMeeting(id,revision)
records the booking parent's acceptance before achievement can be certified.
Test ordinary slot compatibility, isolation, booking concurrency and revisions.

Learning > Parent meetings appears for an assigned teacher with lms.ptm.manage
or a linked parent with lms.ptm.book, under the LMS feature and lms.view.
Select class and subject; families use the active child. Only current enrolments
and current teaching assignments are supported, not temporary cover.

Migration 129 stores lms_parent_meetings per institution, campus, year,
section and subject. POST /v1/lms/meetings returns available slots and personal
meetings. Hosts see their own calendar; parents see only open future slots
and their own bookings for that child. Times display in device time; academic
year boundaries and overdue dates use Asia/Kolkata. No external calendar sync.

POST /v1/lms/scheduleMeeting takes UTC starts, minutes (5-120) and venue.
bookMeeting and cancelMeeting take id and revision. Row locks and participant
calendar locks prevent overlapping PTM appointments within an institution.
Parent cancellation reopens the slot; host cancellation closes it. Only future
slots may be cancelled. Refresh to see changes made by other participants.

Once started, the teacher uses finishMeeting with id, revision, shared notes,
feedback and up to five goals (task, owner, baseline, target and due date).
Both participants use updateGoal with id, revision, index, note and achieved.
Only the host may confirm achievement. The summary tracks progress history
and completed goals; there is no automatic academic scoring. Meeting content
is encrypted using STUDENT_PII_SECRET. Audit events exclude private text.
Test roles, ward isolation, duplicate and overlapping slots, cancellations,
premature completion, stale revisions, goal ownership and narrow screens.

## Phase 26: School events and activities

Learning > Events is a monthly event calendar across accessible subjects of
the selected section and year. It does not change timetable working days.
Use the LMS feature plus lms.events.view, lms.events.manage for organizers
and lms.events.register for students and parents. Teachers remain restricted
to assigned subjects. Only linked parents can approve or decline consent.

Migration 131 adds class events and one registration per student/event.
POST /v1/lms/events lists a month, eventDraft creates a dated activity in
the current subject, eventPublish and eventCancel control visibility.
eventRegister, eventDecline and eventWithdraw use active ward context.
eventRoster and eventResult are manager only. Pending consent reserves no
seat. Confirmed places are limited by capacity. Attendance starts on event
day (India time). Participation and optional award publish separate encrypted
portfolio entries. Corrections archive superseded entries atomically.
No fee or grade changes. Test hidden drafts, assigned scope, cross-ward
privacy, capacity races, consent, stale results and portfolio corrections.

## Phase 27: Clubs, houses and leadership

Learning > Clubs & Houses uses lms.groups.view plus lms.groups.manage for
authorized non-family staff. Groups, contests and rankings span a campus and
year, independent of subject. Roster management requires an accessible section.
Families see only their own current memberships, not other students' names.

Migration 132 stores groups, memberships, competitions and a points ledger.
POST /v1/lms/groups returns groups, standings, competitions and recent points.
groupCreate defines a House, Club or Council. groupMember assigns, transfers,
removes or changes a leadership position. One house per student per campus
year. Multiple clubs and councils allowed. groupPoints records an adjustment
with a reason. contestCreate schedules two or more houses; contestScore
posts all results together, with corrections applied as point differences.
Results are ranked by points, ties share rank. Check scoped access,
transfers, family privacy, duplicate awards and stale corrections.
