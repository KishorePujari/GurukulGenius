# Staff & HR — API Contracts

Base: `/v1/hr-staff`

## Core staff
- `GET /lookups`
- `GET /staff`
- `POST /staff/upsert`
- `PATCH /staff/status`
- `PATCH /staff/archive`
- `PATCH /staff/restore`
- `POST /staff/photo/upload`
- `GET /staff/sensitive`

## Workflow and qualifications/experience
- `GET /staff/workflow`
- `POST /staff/workflow/qualification/upsert`
- `PATCH /staff/workflow/qualification/deactivate`
- `POST /staff/workflow/experience/upsert`
- `PATCH /staff/workflow/experience/deactivate`
- `POST /staff/workflow/attendance/upsert`
- `POST /staff/workflow/leave/upsert`
- `GET /staff/workflow/requests`
- `POST /staff/workflow/request/review`

## Leave policy and requests
- `GET /leave/policies`
- `POST /leave/policies/upsert`
- `GET /leave/requests`
- `POST /leave/requests/apply`
- `POST /leave/requests/review`

## Self-service + tasks
- `GET /self/profile`
- `POST /self/profile/upsert`
- `POST /self/photo/upload`
- `GET /self/workflow`
- `POST /self/workflow/document/upload`
- `GET /self/leave-summary`
- `GET /tasks`
- `POST /tasks/state`

## Utility
- `GET /validation-rules`
- `POST /validation-rules/upsert`
- `GET /ifsc/details`
- `GET /capability-status`
