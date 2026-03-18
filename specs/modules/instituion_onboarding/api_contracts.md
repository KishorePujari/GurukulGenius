# Institution Onboarding API Contracts

Base:
`/v1/onboarding`

## Templates

### GET /templates
List available onboarding templates.

### GET /templates/{id}
Get onboarding template detail.

### POST /templates/upsert
Create or update onboarding template.

### PATCH /templates/{id}/status
Activate/deactivate template.

---

## Drafts

### GET /drafts
List onboarding drafts.

### GET /drafts/{id}
Get onboarding draft detail.

### POST /drafts/upsert
Create or update onboarding draft.

---

## Provisioning Jobs

### POST /jobs/create
Create onboarding job and start provisioning.

### GET /jobs
List onboarding jobs.

### GET /jobs/{id}
Get onboarding job summary.

### GET /jobs/{id}/steps
Get onboarding step details.

### POST /jobs/{id}/retry
Retry failed step(s) or resume job.

### POST /jobs/{id}/rollback
Initiate rollback where allowed.

---

## Readiness

### GET /jobs/{id}/readiness
Get readiness checklist for onboarding job.

---

## Clone

### POST /clone/create
Create onboarding job from existing institution/template blueprint.

---

## Outputs

### GET /jobs/{id}/outputs
Get created entity references and outputs.

---

## Preview

### POST /preview
Preview provisioning summary before execution.

Returns:
- steps to be executed
- modules to be enabled
- admin accounts to be created
- warnings