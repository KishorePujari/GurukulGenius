# Campus Security (migration 117)

Operations > Campus Security, or the root Campus Security link for parents.
Requires VISITOR_MANAGEMENT and visitor.view. An administrator adds the
campus gate and earliest pickup time (IST) first. Print a gate sign to let
parents preselect the gate. Its QR is not proof of presence or authorization.

- visitor.register: request a visit with a named host, gate and time window.
  visitor.approve: a different account reviews it. The requester can show or
  print the approved QR. Security scans the pass for entry and again for exit.
- pickup.request: linked parents only. Select a child from the header; name the
  collector and relationship for one visit. One non-cancelled, non-rejected
  pickup per student and IST day. No permanent guardian registry. Do not enter
  phone numbers, addresses or ID documents. Confirm custody restrictions
  independently against the school's current authorized records.
- pickup.approve: currently assigned teachers or authorized campus managers
  approve, then release to the supervised pickup area. Approval is not exit.
- visitor.gate: scan, match the gate, child and original ID, then confirm exit.
  For pickup the gate account must differ from requester, approver and releaser.
  A live connection is required. Never release on QR alone. Escalate expired,
  cancelled, disputed or unavailable passes to the designated administrator.
- visitor.alert: explicitly raise or resolve an incident. The dashboard shows
  active incidents. Queue generic urgent alerts for security and campus leaders
  when notifications and preferences allow. These are not emergency service
  calls, receipt acknowledgements or evacuation instructions. Use the school's
  emergency procedures independently. No live dispatch is tested by the suite.

POST /v1/visitor/{schools,wards,options,list,gate,sign,request,pass,scan,change,
history,alert,resolve} with bearer session. Scope by institutionId and campusId;
parents also supply studentId. See visitor.ts for request and action schemas.
Lists are paginated at 25 rows. Pass codes are opaque UUIDs generated in
PostgreSQL; QR images generated locally. Gate transactions check current state,
code, expiry, gate and version. Use check-visitor-ui.cjs (mock browser),
tests/visitor.test.ts and check-fee-payments.ts (local database rollback).
Test physical scanners, live notification delivery and staff permissions on
a staging campus before operational use.
