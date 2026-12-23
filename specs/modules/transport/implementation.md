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
Phase 47 reuses the latest position and located columns, cleared on finish.
No GPS trail. Migration 152 adds a hashed, session-bound two-hour upload
credential issued by POST /v1/transport/sharing for one assigned active trip.
Only POST position accepts it (stop:true revokes it without sending GPS).
Stop cancels tracking locally even offline; network revocation is best effort.
POST /v1/transport/live with bearer authorization
and list scope returns a short-lived SSE subscription. Recheck list access
on renewal, trip events and listener reconnect. Use a session connection
(DATABASE_LISTEN_URL) and disable proxy buffering. Only a trip reference
travels on gg_transport; fetch one scoped fix per interested API process.
Families lose access after Absent or Alighted. Hidden viewers disconnect.

Boarding, alighting and changed delay estimates (including returning to schedule)
create TRANSPORT_ALERT system messages in the same transaction as the event.
Delays exclude absent and alighted riders. Active linked parent profiles with
transport.view receive one inbox entry per event and a queued push when a mobile
token is active, subject to notification policies and preferences. Alerts link
to transport.html and omit student identifiers, stops and location. Dispatch
and retries use the communication delivery worker, not the trip request.

Phase 14 (migration 119): POST arrive with route, trip and stop under the active
institution and campus. Managers or assigned operators confirm the next stop by
direction-specific time, using route order for ties. The append-only
transport_stop_events record is unique per trip and stop. Confirmation does not
mark passengers. Arrival targets only waiting pickup riders or boarded drop
riders at that stop. Absent also queues a family update. Routes show aboard
counts and progress; families only see their own arrival status.

POST journeys with institutionId, campusId, studentId and 1-based page returns
25 individual passenger events and a more flag for the selected linked student.
My journeys survives removal of the route assignment. No GPS history is returned.
Share location starts only from the visible Transport screen. Native shells
use a visible Android foreground service or iOS background location indicator,
with a saved session, up to two hours. Stop from Transport, on sign-out or
on rejected trip updates. Keep the app running. Web fallback is foreground
only. Moving fixes target 12 seconds; stationary fixes target 60 seconds.
No offline trail or replay. Verify lock, permission denial, Stop, revoked
access, terminal marks, trip finish and stale positions on real devices.
