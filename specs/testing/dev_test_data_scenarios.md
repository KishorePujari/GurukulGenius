# Dev Test Data Scenario Registry

## Purpose

This file defines how we manage QA test scenarios for one-click reseed in local/dev environments.

Seed command:

```bash
cd /Users/kp020987/Documents/Gurukul\ Genius/api
npm run seed:dev:reset
```

The command must always:

1. delete previously seeded DEV fixtures
2. recreate deterministic fixtures
3. regenerate `/Users/kp020987/Documents/Gurukul Genius/web/dev_test_users.js`

---

## Source of Truth

Current implementation source:

- `/Users/kp020987/Documents/Gurukul Genius/api/scripts/seed-dev-reset.ts`
- `/Users/kp020987/Documents/Gurukul Genius/web/dev_login.html`
- `/Users/kp020987/Documents/Gurukul Genius/web/dev_login.js`

Do not manually edit `web/dev_test_users.js`; it is generated.

---

## Current Scenarios

1. `ROLE_BASELINE`
- One login user for each active role in `roles`.
- Used for menu/RBAC smoke checks.

2. `PARENT_SINGLE_WARD`
- Parent account linked to exactly one ward.
- Used for parent-specific homework/attendance validation.

3. `PARENT_MULTI_WARD`
- Parent account linked to two wards.
- Used for ward switch behavior and multi-ward views.

4. `HOMEWORK_AUTHORING`
- Teacher account + seeded homework records.
- Used for create/publish/list/analytics flow.

---

## How to Add a New Scenario

Update `api/scripts/seed-dev-reset.ts` in these places:

1. `SCENARIO_MOBILES`
- Add deterministic mobile for the new scenario account(s).

2. Scenario fixtures
- Add or update domain fixtures (`STUDENT_FIXTURES`, `HOMEWORK_FIXTURES`, etc.).

3. Account/profile seeding
- Add account/profile/role upsert logic for the scenario.

4. Generated metadata
- Add scenario definition under `scenarios` in generated payload.
- Add aliases for quick-fill in `dev_login`.

5. Cleanup rules
- Ensure prior data for new fixtures is removed during reset.

---

## Data Hygiene Rules

Use deterministic tags/prefixes so reset is safe:

- Homework title prefix: `[DEVQA]`
- Student unique id prefix: `DEVQA-`
- Scenario display name prefix: `[DEVQA]`
- Scenario mobiles: fixed values from env defaults

This allows delete/recreate without touching production-like user data.

---

## Future-Proof Pattern

When new modules need test fixtures:

1. keep module fixture data in constants
2. seed in one transaction
3. include scenario metadata in generated `GG_DEV_TEST_USERS`
4. expose scenario in `dev_login` dropdown
5. document here (append section)

If fixture complexity grows, split by module:

- `api/scripts/dev-fixtures/homework.ts`
- `api/scripts/dev-fixtures/attendance.ts`
- `api/scripts/dev-fixtures/communication.ts`

and call them from `seed-dev-reset.ts`.

---

## Validation Checklist (after each scenario update)

1. Run `npm run seed:dev:reset`
2. Open `/Users/kp020987/Documents/Gurukul Genius/web/dev_login.html`
3. Verify scenario appears in dropdown
4. Apply scenario and login works
5. Verify scenario-specific page data is visible
6. Re-run seed and confirm old data is replaced cleanly
