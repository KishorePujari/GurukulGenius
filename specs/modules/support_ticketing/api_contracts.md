# api contracts

Offline POST /v1/sync-telemetry/workflows accepts ticket (create) and
respond (reply, escalate, reopen). Family items require studentId, and
responses require the ticket id and original revision. No offline routing,
resolution or rating. Revalidate the linked student and campus on replay.

POST /v1/support/:action with bearer authentication. schools, wards, options, list, create, detail, reply, claim, route, escalate, resolve, reopen and rate. Mutations of existing tickets require id and revision. Scope by institutionId, campusId and family studentId.
