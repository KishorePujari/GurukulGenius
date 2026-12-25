# Attendance Module Workflows

## 1. Teacher Marking Flow
1. Select institution/campus/course/section/date.
2. Load students.
3. System resolves effective attendance policy.
4. UI adapts to policy and device view.
5. Teacher marks statuses using single/bulk/gesture mode.
6. Save attendance session.
7. Notifications may trigger based on policy.

## 2. Admin Review Flow
1. Open attendance review matrix.
2. Select month and section scope.
3. Review session history and exceptional cells.
4. Modify allowed entries or raise correction workflow.
5. Save updates.
6. Audit changes recorded.

## 3. Compliance Flow
1. Select scope and period/date range.
2. Load expected vs actual marking summary.
3. Review missing attendance and late marking.
4. Drill into teacher/section level.

## 4. Leave Flow
1. Parent/student submits leave request.
2. Approver reviews request.
3. Approver approves/rejects.
4. Approved leave is reflected in attendance review and summary views.

## 5. Correction Flow
1. User submits correction request.
2. Approver reviews old/new values and reason.
3. Decision is recorded.
4. Approved correction updates review data and audit logs.

## 6. Parent Review Flow
1. Parent opens ward attendance screen.
2. Selects ward if multiple.
3. Views summary, trend, leave history, and class-average comparison.

## Phase 107: mobile school workspaces

Use the school selector offline to read downloaded attendance for linked
children or assigned class registers. Other profiles are read-only; marking
uses the active authenticated teacher's existing register and queue. Never
move unsent marks to another profile. See Homework API contracts for the
school download protocol. Test expiry, reassignment and device unlock.

### MVP-02: requester leave while disconnected

The mobile requester uses the saved linked child and campus. Only date range,
status and student context are downloaded. Creation uses the encrypted workflow
queue; no attachment, cancellation or approval is accepted offline. Recheck
authorization and linkage on replay, serialize overlap detection per student
and commit receipt, request and audit together. Conflicts require review.
Apply migration 200 before deploying mobile clients. The workflow batch
accepts operation `leave` with campusId, studentId, fromDate, toDate, reason,
requestId and recorded timestamp. Never send attachments with this operation.
