# Homework Screens

## 1. Homework Feed
/homework

- list view
- filters:
  - subject
  - status
  - due date

---

## 1A. Parent Homework Feed
/homework_parent

- parent/student specific page
- no page-level ward selector (uses global top ward/profile switch)
- day-wise grouped feed
- latest due date on top
- day tone headers for quick scan:
  - Needs Attention (overdue)
  - Today Priority
  - Tomorrow
  - Upcoming
- quick status:
  - pending
  - submitted
  - evaluated
  - late pending

---

## 2. Create Homework
/homework/create

Fields:
- class/section
- subject
- title
- description
- attachments
- due date
- marks
- difficulty
- assignment type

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

---

## 5. Evaluation Screen
/homework/:id/evaluate

- student list
- quick grading
- feedback

---

## 6. Calendar View
/homework/calendar

- weekly/monthly view

---

## 7. Analytics
/homework/analytics

- completion %
- late submissions
- subject performance
