# Facilities: api contracts

Native offline clients use POST /v1/sync-telemetry/workflows. The repair,
dispatch and progress operations use report, assign and progress respectively.
Dispatch and progress require the original version. Receipt, work order,
history and audit changes commit together. A 409 requires individual review.

POST /v1/facilities/:action with Bearer token. schools, campuses, read, report, assign, progress, contract, plan, stop, expense, history. Supply institutionId and campusId after campus selection. Mutations to existing orders require id and version.
