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
  Add registration=1 and campusId to obtain effective employee registration
  rules for creation or editing. Include staffId for audited access to
  saved answers. Submit registration: {revision, answers} on staff/upsert
  when published. Existing bound inputs remain in their native fields.
  Custom answers are stored encrypted and read through audited staff details.
- Online Settings > Registration Settings shares /students/field-policy/designer
  with registrationType=employee. Requires HR Settings and Staff Management
  plus hr.manage for publication or campus proposals. Chairman and Principal
  review with hr.view or hr.manage. Campus drafts never change live rules.
- Legacy POST /validation-rules/upsert refuses writes. Publish through the designer.
- POST /payroll/defaults in salary mode requires payroll.settings.manage and
  company, Super Admin or HR Admin scope. Supply the defaults version from load.
- `GET /ifsc/details`
- `GET /capability-status`
