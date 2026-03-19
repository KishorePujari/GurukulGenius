# Academics Module — Page Bindings

## Capability
ACADEMICS

---

## Page: Academics Dashboard

route: /academics

view_feature: academics.view

navigation:
- group: Academics
- label: Academics

---

## Page: Courses / Programs

route: /academics/courses

view_feature: academics.manage

navigation:
- group: Settings
- label: Courses

actions:
- add_course → academics.manage → show
- edit_course → academics.manage → show

roles:
- ADMIN → full
- others → none

---

## Page: Classes / Sections

route: /academics/classes

view_feature: academics.manage

navigation:
- group: Settings
- label: Classes

---

## Page: Subjects

route: /academics/subjects

view_feature: academics.manage

navigation:
- group: Settings
- label: Subjects

---

## Page: Syllabus

route: /academics/syllabus

view_feature: academics.view

navigation:
- group: Academics
- label: Syllabus

actions:
- upload_syllabus → academics.manage → hide

roles:
- TEACHER → partial
- STUDENT → view
- PARENT → view

---

## Page: Lesson Plan

route: /academics/lesson-plan

view_feature: academics.lesson.manage

navigation:
- group: Academics
- label: Lesson Plan

actions:
- create_plan → academics.lesson.manage → show
- track_completion → academics.lesson.manage → show

guru:
- "Show today's lesson plan"