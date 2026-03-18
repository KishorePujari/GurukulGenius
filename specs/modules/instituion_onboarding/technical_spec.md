# Institution Onboarding Technical Spec

## Backend Surface

Recommended route:
- institution-onboarding.ts

Service areas:
- template service
- draft service
- provisioning service
- retry/rollback service
- readiness evaluation service
- output summary service

## Execution Model

Recommended model:
- synchronous validation
- async provisioning job for actual creation

Why:
- one-click onboarding can trigger many module seeds
- progress tracking improves UX
- retries and partial failures are easier to manage

## Job Execution

Recommended:
- onboarding job table
- onboarding job steps table
- queue worker or orchestrated service
- step-by-step status persistence

## Integration Points

Provisioning service must call:
- institution management
- branding/settings services
- master data seed logic
- dashboard/navigation seed logic
- module enablement logic
- template application logic

## Logging

Each step must log:
- step start
- step end
- result
- created record references
- error details if failed

## Recovery Strategy

- do not bury provisioning failures
- steps must be resumable where practical
- summary UI must show partial completion state