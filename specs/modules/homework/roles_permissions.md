# Homework Roles & Permissions

## Teacher
- create homework
- edit homework
- evaluate submissions

## Student
- view homework
- submit homework

## Parent
- view homework
- view performance
- access dedicated parent feed (`/homework_parent`) scoped to active ward/profile context

## Company Roles (COMPANY_CEO, COMPANY_ASSOCIATE)
- cross-institution view for manage feed, calendar and analytics (as permitted by scope)

## Institution Leadership (SUPER_ADMIN, CAMPUS_ADMIN, PRINCIPAL)
- view/manage institution homework
- analytics
- on `/homework_parent`, institution leadership users are auto-scoped to active profile campus by default (campus filter hidden), except `SUPER_ADMIN`.

---

## Features

- homework.view
- homework.create
- homework.submit
- homework.evaluate
- homework.analytics

---

## Permission Separation (Implemented)

- `homework.create`
  - required for:
    - Add Homework button
    - Modify action
    - Save Draft
    - Publish
    - attachment add/remove during create/edit flow
- `homework.evaluate`
  - required for evaluation workflows only
  - does **not** grant create/edit rights by itself
- `homework.view`
  - allows list/detail read access based on tenant + role scoping

UI rule:
- if user lacks `homework.create`, create/edit controls must be hidden or disabled with read-only message.
- sidebar visibility must be permission-based:
  - `Homework` (`/homework_parent`) visible only when user has `homework.view`
  - `Manage Homework` (`/manage_homework`) visible only when user has any of:
    - `homework.create`
    - `homework.evaluate`
    - `homework.manage`
- role-aware campus filtering on `homework_parent`:
  - campus selector visible only for `COMPANY_CEO`, `COMPANY_ASSOCIATE`, `CHAIRMAN_FOUNDER`, `SUPER_ADMIN`
  - other roles are auto-scoped to active profile campus
