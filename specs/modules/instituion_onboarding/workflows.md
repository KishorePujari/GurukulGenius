# Institution Onboarding Workflows

## 1. One-Click Template Onboarding

1. User opens onboarding dashboard.
2. Selects template.
3. Enters required minimal inputs.
4. Clicks Create Institution.
5. System validates inputs.
6. Onboarding job is created.
7. Provisioning engine executes steps in sequence.
8. Status page updates progress.
9. Institution is created.
10. Readiness summary is shown.

---

## 2. Guided Onboarding Workflow

1. User opens onboarding wizard.
2. Completes all setup steps.
3. Reviews final summary.
4. Triggers provisioning.
5. System runs provisioning job.
6. Outputs summary and checklist.

---

## 3. Clone Existing Template Workflow

1. User selects Clone Existing.
2. Chooses source institution or saved template.
3. Selects which settings to copy.
4. Edits institution-specific fields.
5. Triggers provisioning.
6. System creates new institution from clone blueprint.

---

## 4. Partial Failure Recovery Workflow

1. Onboarding job fails at a step.
2. Error is logged.
3. UI shows failed step and reason.
4. User may retry failed step(s).
5. System resumes from safe point.
6. Successful completion updates summary.

---

## 5. Rollback Workflow

1. Critical provisioning failure occurs.
2. Rollback policy determines whether to:
   - full rollback
   - partial rollback
   - hold partial state for manual correction
3. Rollback summary is logged.
4. User sees final state clearly.

---

## 6. Post-Onboarding Review Workflow

1. User views onboarding result.
2. Reviews readiness checklist.
3. Opens required settings screens for missing configuration.
4. Completes remaining setup.
5. Institution becomes pilot-ready or go-live ready.

---

## 7. Save Draft Workflow

1. User starts onboarding wizard.
2. Saves draft before provisioning.
3. Draft can be reopened and edited later.
4. Provisioning only starts when Create Institution is confirmed.