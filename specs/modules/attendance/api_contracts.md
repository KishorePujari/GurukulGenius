# Attendance API Contracts

GET /v1/attendance/offline-roster (Bearer, no-store) returns the current teacher's
profileId, institutionId, day (Asia/Kolkata) and assigned classes with campus,
periods, taken period numbers and student id/name/roll/approved leave flag.
Requires attendance.manage, active account, matching staff, campus and section scope.

POST /v1/attendance/sessions/upsert also accepts token, institutionId, profileId,
requestId, expectedVersion "0", and 1-20 registers with independent UUID requestIds,
expectedVersion "0", campusId, campusCourseSectionId, attendanceDate, periodNo
and complete studentId/status entries. Each register commits independently.
409 requires review; other registers may already have committed. Retry with
unchanged register IDs. No automatic overwrite of an existing register.

Base:
`/v1/attendance`

## Lookup and policy

### GET /lookups
Optional query: `currentLesson=1`. For an authorized teacher with exactly one
current lesson in scope, the response includes `currentLesson` with `sectionId`,
`day` and `period`. Absence is normal. Clients must match the day, institution
and returned section list; explicit timetable links take precedence.
When no lesson is current, a sole active teacher assignment may be returned
as `singleAssignment`. The teacher roster includes `attendanceMode`, optional
`afternoonStart` and `closed` per class. Closed classes cannot be marked offline.

Returns:
- attendance statuses
- attendance modes
- relevant filters/lookups
- institutions
- campuses
- courses
- sections

UI rule:
- if one institution in accessible list, client auto-selects and hides institution selector

### GET /capability-status
Returns:
- role/capability status for attendance features

### GET /policies
List available attendance policies.

### GET /policies/effective
Resolve effective attendance policy for given scope.

### POST /policies/upsert
Create or update policy.
Mode `TWICE_DAILY` requires two sessions per day. `afternoonStart` is optional
HH:mm school time (default 12:00); it determines the suggested session, not
an authorization window. Session numbers outside 1 and 2 are rejected.

---

## Sessions

### POST /sessions/upsert
Create or update attendance session and entries.

Request skeleton:
{
  "token": "...",
  "campusCourseSectionId": "...",
  "attendanceDate": "YYYY-MM-DD",
  "periodNo": 1,
  "entries": [
    { "studentId": 1, "status": "PRESENT", "remarks": "" }
  ]
}

### GET /sessions
List sessions by scope/date.

### GET /sessions/entries
Return detailed entries for a session.

---

## Analytics and reports

### GET /compliance
Return attendance compliance summary.

### GET /reports
Return/export attendance reports by requested type.

---

## Corrections

### GET /corrections
List correction requests.

### POST /corrections/request
Submit correction request.

### POST /corrections/review
Approve/reject correction request.

---

## Leaves

### GET /leaves
List leave requests.

### POST /leaves/request
Submit leave request.

Request skeleton:
{
  "token": "...",
  "studentId": 1,
  "fromDate": "YYYY-MM-DD",
  "toDate": "YYYY-MM-DD",
  "reason": "Medical leave"
}

### POST /leaves/review
Approve/reject leave request.

---

## Parent / Ward

### GET /wards
List wards visible to logged-in parent.

### GET /ward-summary
Return ward attendance summary, trends, leave history, and comparison metrics.
