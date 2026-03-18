# Dev Role Test Users

This is a development-only utility to create one login user for each active role.

## 1) Run the seed

```bash
cd /Users/kp020987/Documents/Gurukul\ Genius/api
npm run seed:dev-role-users
```

Optional environment overrides:

- `DEV_TEST_PASSWORD` default: `Admin@123`
- `DEV_TEST_MOBILE_BASE` default: `9300000000`
- `DEV_TEST_INSTITUTION_CODE` default: first active institution
- `DEV_TEST_CAMPUS_CODE` default: first active campus in selected institution

## 2) Open helper login page

Open:

`/Users/kp020987/Documents/Gurukul Genius/web/dev_login.html`

The page uses generated file:

`/Users/kp020987/Documents/Gurukul Genius/web/dev_test_users.js`

## 3) Login workflow

- Use alias (`teacher`, `parent`, `company_ceo`, etc.)
- Click `Auto Fill`
- Click `Login Now`
- You will be redirected to dashboard with auth session stored in local storage

## 4) Safety

- Script is blocked outside development unless `ALLOW_DEV_SEED=true`.
- Existing production login page is unchanged.
- Intended only for local QA/UAT.

