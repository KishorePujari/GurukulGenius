# Dev Test Data (One-Click Reset)

This is a development-only utility to reset and reseed QA data for quick end-to-end testing.

It creates:

- one baseline user for each active role
- parent single-ward scenario
- parent multi-ward scenario
- homework authoring teacher scenario
- DEVQA students + homework fixtures tied to active institution/campus/course/section

## 1) Run the seed

```bash
cd /Users/kp020987/Documents/Gurukul\ Genius/api
npm run seed:dev:reset
```

Optional environment overrides:

- `DEV_TEST_PASSWORD` default: `Admin@123`
- `DEV_TEST_ROLE_MOBILE_BASE` default: `9390000000`
- `DEV_TEST_INSTITUTION_CODE` default: first active institution
- `DEV_TEST_CAMPUS_CODE` default: first active campus in selected institution
- `DEV_TEST_PARENT_SINGLE_MOBILE` default: `9399000101`
- `DEV_TEST_PARENT_MULTI_MOBILE` default: `9399000102`
- `DEV_TEST_TEACHER_MOBILE` default: `9399000103`

The command is idempotent for DEVQA fixtures:

- removes previously seeded DEVQA homework + DEVQA students
- removes previously managed scenario accounts/mobiles
- recreates fixtures fresh in one run

## 2) Open helper login page

Open:

`/Users/kp020987/Documents/Gurukul Genius/web/dev_login.html`

The page uses generated file:

`/Users/kp020987/Documents/Gurukul Genius/web/dev_test_users.js`

## 3) Login workflow

- Select scenario (`Parent (Single Ward)`, `Parent (Multiple Wards)`, etc.) and click `Apply Scenario`,
  or use alias (`teacher`, `parent`, `company_ceo`, etc.)
- Click `Auto Fill` (optional)
- Click `Login Now`
- You will be redirected to dashboard with auth session stored in local storage

## 4) Safety

- Script is blocked outside development unless `ALLOW_DEV_SEED=true`.
- Existing production login page is unchanged.
- Intended only for local QA/UAT.
