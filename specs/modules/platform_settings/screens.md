# Platform Settings Module — Screens

## Implemented screens
- Platform Health > Mobile releases: create, adjust, pause and review
  policy history. Native startup: update in store, retry, or later when
  optional. Never sign out or clear pending work to enforce a version.
- Rollout guard: recovery percentage, evidence, cooldown and manual review.
  Stop automatic increases also stops recovery, including the final stage.
- Platform Health: review estimated failures, uncertainty, device cohorts,
  active exclusions and suggested next action under Rollout guard.
- Platform Health: opt in to the displayed schedule at publication. Inspect
  success, health, stability and next percentage; stop further increases
  with a reason. Reload stale edits after a worker publication.
- Platform Health: live rollout guard status independent of staged edits.
- platform_health.html: Compatibility & rollouts. Stage restrictions, review
  the audience and percentage, publish with a reason, or restore a revision.
- `company_config.html`
- `institution_config.html`
- `capability_registry.html`
- `capability_features.html`
- `institution_management.html`
- `campus_management.html`
- `class_assignment_roles_software.html`
- `rbac_matrix.html`

## Screen objectives
- Manage software-level capabilities.
- Manage institution-level capability overrides (company control-plane only).
- Manage institution onboarding (company scope).
- Manage campus setup under institution.
- Define software-level class assignment role catalog.
- Manage software RBAC baseline defaults.

## Current status
- Baseline CRUD implemented.
- UI integrated into shared navigation.
- Access policy: `institution_config.html` is platform-only (company roles only).
- Access policy: `rbac_matrix.html` is platform-only (company roles only).
### Server Registry and Institution Routing

Platform Settings > Server Routing. Register a deployment-approved server, edit its region
or availability, select a school, inspect its current destination and confirm reassignment.
Do not show infrastructure addresses. Reject stale changes and disabled destinations.
