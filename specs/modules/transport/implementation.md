# Campus transport
Transport (transport.html) uses the existing TRANSPORT_MANAGEMENT switch.
POST /v1/transport/:action via the gateway with bearer token. schools and
options resolve scope. list, students, roster and history take institutionId
and campusId. Family views require the selected linked studentId.
transport.manage: vehicle, route, assign, remove, start, finish, mark, delay.
transport.operate with transport.view: assigned driver/attendant trips only.
Only assigned crew may share their location (position). Families have read-only
access to their own assignment, trip status and marks. Other viewers see summaries.
Migration 098 stores vehicles, route and compliance settings, ordered stops,
student mappings, trip snapshots and append-only passenger events. One vehicle
and one crew per route; release by retiring a route. Trips freeze the roster.
Pickup and Drop have independent capacity checks. Boarded must precede Alighted;
Absent is terminal. Close only once every rider is accounted for.
Location is the last foreground fix only, removed on closure. No background
tracking, persistent GPS trail or external vehicle tracking provider.

Boarding, alighting and changed delay estimates (including returning to schedule)
create TRANSPORT_ALERT system messages in the same transaction as the event.
Delays exclude absent and alighted riders. Active linked parent profiles with
transport.view receive one inbox entry per event and a queued push when a mobile
token is active, subject to notification policies and preferences. Alerts link
to transport.html and omit student identifiers, stops and location. Dispatch
and retries use the communication delivery worker, not the trip request.
