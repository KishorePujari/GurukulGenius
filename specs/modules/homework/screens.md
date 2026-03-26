# Homework Screens

## 1. Homework Feed
/manage_homework

- list view
- filters:
  - institution (hidden when only one institution available)
  - campus
  - course
  - section
  - subject
  - status
  - due from / due to
  - search
- actions:
  - add homework
  - calendar
  - analytics

---

## 1A. Parent Homework Feed
/homework_parent
- For parents just show the ward name in the header and no filters.
- Filters
  - Show instiution selection if the logged user has access to more than on institution like Company roles otherwise hide it.
    by default access to institution they belongs to.
  - Show campuses selection if they have access to more than one campus, some times we get it by role like Company roles, Chairman, 
    Super admin, or if we select more than one institution access to a user in users table.
  - Class filter to almost all admin roles like company roles, institute admins, teachers etc. As soon as user changes class we need to update only those sections in section filter.
  - Section filter to almost all the users who has access to class filter.
  - Subject filter to almost all the users who has access to section filter.
- shared page with role-aware behavior
- parent/student specific experience includes:
  - ward selector in top header (global context switcher used across modules like homework/fees)
  - on-page ward details panel (name + admission number + class/section)
  - no page-level filters for parent/student
- homework feed is ward-scoped and shows assigned published items (not submitted-only)
- day-wise grouped feed with immediate priority:
  - Today
  - Tomorrow
  - Upcoming (nearest date first)
  - Overdue
- clean card layout with:
  - title
  - subject/course/section
  - due date/time
  - open details
- for non parent/student roles (chairman, super admin, campus admin, principal, teacher, company roles):
  - role-aware filter strip on top
  - class/course filter
  - section filter
  - subject filter
  - campus filter only for:
    - COMPANY_CEO
    - COMPANY_ASSOCIATE
    - CHAIRMAN_FOUNDER
    - SUPER_ADMIN
  - all other roles default to their active profile campus (campus control hidden)

---

## 2. Create Homework
/manage_homework (Add Homework modal)

Fields:
- class/section
- subject
- due date & time (required, default = tomorrow on new record)
- title
- description
- attachments
  - upload PDF
  - upload image
  - capture photo (mobile camera)

Collapsible groups:
- Advanced Options:
  - academic year
  - assignment type
  - difficulty
  - estimated minutes
  - max marks
  - allow resubmission
- Language & Typing:
  - script language (required, default from active profile/subject heuristic; fallback English)
  - secondary language (optional)
  - input mode
  - suggestion helper

Modal actions:
- Save Draft
- Publish
- Close

Permission behavior:
- `homework.create` required for Add/Modify modal access.
- users without `homework.create` can still open feed/detail (if they have view scope) but cannot:
  - open Add modal
  - open Modify modal
  - save draft
  - publish changes

Behavior:
- unicode typing must support Kannada, Hindi, Telugu, Tamil, Malayalam, Marathi, Urdu and English
- transliteration helper is optional and must not block native keyboard usage
- when script language is English (`en-IN`), secondary language + typing mode + suggestion helper controls are hidden
- attachment preview/remove before save
- attachments uploaded against saved homework id

---

## 3. Homework Detail
/homework/:id

- full description
- attachments
- submissions list
- for parent/student: only linked ward submissions visible

---

## 4. Submission Screen
/homework/:id/submit

- upload file
- text entry
- preview
- language-aware typing (same modes as create screen)
- mobile camera capture support

Submission Fields:
- homework id (readonly context)
- student/ward identity (resolved from active profile)
- submission type:
  - FILE
  - TEXT
  - BOTH
- text answer
- attachment(s):
  - PDF
  - image
  - captured photo

Actions:
- Save Draft (optional local-only for offline resume)
- Submit
- Re-submit (only if `allowResubmission=true`)

Validation:
- if type=FILE => file mandatory
- if type=TEXT => text mandatory
- if type=BOTH => both mandatory
- due-date check on submit:
  - late submissions allowed and marked `is_late=true`
  - block only when homework status = `CLOSED` / `ARCHIVED`

---

## 5. Evaluation Screen
/homework/:id/evaluate

- student list
- quick grading
- feedback

Evaluator Controls:
- filter by status:
  - SUBMITTED
  - RESUBMITTED
  - EVALUATED
  - REJECTED
- quick marks entry
- feedback text
- optional feedback audio URL
- bulk action:
  - mark evaluated for selected rows
  - reject selected rows

Rules:
- marks cannot exceed homework `max_marks` when max marks exists
- each evaluation must stamp:
  - evaluator account/profile
  - evaluated timestamp
- evaluation history remains auditable (latest shown as active)

---

## 6. Calendar View
/homework_calendar

- weekly/monthly view
- institution selector hidden when only one institution available

---

## 7. Analytics
/homework_analytics

- completion %
- late submissions
- subject performance
