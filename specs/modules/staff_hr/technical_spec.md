# Staff & HR Module — Technical Spec

## Backend surface
- Route: `hr-staff.ts`
- Related: workflow/leave behavior via staff services and migrations

## Schema tracks
- Normalized staff schema (`039`, `040`)
- HR rules and media/pay-rule extensions (`031`, `032`, `036`)
- Workflow/leave policy support (`042`, `043`)

## Security
- Sensitive identity fields with masking/encryption pattern where configured.
- Role-based edit/approve expectations for self-service trajectories.
