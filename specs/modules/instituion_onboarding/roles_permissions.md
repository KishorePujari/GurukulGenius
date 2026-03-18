# Institution Onboarding Roles and Permissions

## Company Roles

### COMPANY_CEO
Can:
- create onboarding templates
- create institutions
- run provisioning jobs
- retry/rollback onboarding jobs
- clone from existing templates
- view onboarding reports

### COMPANY_ASSOCIATE
Can:
- run onboarding for allowed templates
- create drafts
- monitor provisioning jobs
- view onboarding history
- retry allowed failures where permitted

---

## Institution Roles

By default, institution roles should not create new tenant institutions.

Optional exceptions:
- chain-managed franchise workflows
- delegated institution setup support flows

Such exceptions must be explicitly permission-gated.

---

# Suggested Permission Codes

onboarding.template.manage
onboarding.template.view
onboarding.job.create
onboarding.job.view
onboarding.job.retry
onboarding.job.rollback
onboarding.clone.create
onboarding.readiness.view
onboarding.report.view