# Institution & Campus Data Model

## institutions

Fields:

- id
- name
- code
- board
- address
- contact_email
- contact_phone
- created_at

---

## campuses

Fields:

- id
- institution_id
- name
- code
- address
- district (optional, 100 characters, migration 216)
- campus_admin_id
- created_at

---

## academic_years

Fields:

- id
- institution_id
- year_name
- start_date
- end_date
- status

---

## courses

Fields:

- id
- institution_id
- campus_id
- course_name
- board
- duration

---

## classes

Fields:

- id
- course_id
- academic_year_id
- class_name
- section_name
- class_teacher_id
