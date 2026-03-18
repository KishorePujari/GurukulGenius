# Institution Onboarding Default Templates

This document defines standard onboarding templates to support one-click provisioning.

---

# 1. CBSE School Template

Recommended for:
- K-12 schools following CBSE

Defaults:
- institution_type = school
- board = CBSE
- attendance = daily or period-wise
- exams = unit test + term + final
- modules enabled:
  - students
  - attendance
  - exams
  - fees
  - communication
  - reports
  - dashboards
- optional enabled:
  - transport
  - library
  - LMS
  - AI

Seed items:
- standard class structure
- common exam terms
- attendance defaults
- report card template
- communication templates

---

# 2. State Board School Template

Recommended for:
- state board schools

Defaults:
- institution_type = school
- board = state board
- attendance = daily
- exams = periodic + annual
- modules enabled:
  - students
  - attendance
  - exams
  - fees
  - communication
  - reports

Seed items:
- state board-aligned defaults
- standard grade naming
- basic attendance and grading setup

---

# 3. College Template

Recommended for:
- degree colleges
- PU/Junior colleges

Defaults:
- institution_type = college
- academic_structure = semester
- attendance = subject/session-based
- modules enabled:
  - students
  - attendance
  - academics
  - exams
  - fees
  - HR
  - communication
  - reports
  - dashboards

Seed items:
- semester structures
- program-based exam defaults
- subject mapping starter setup

---

# 4. Training Institute Template

Recommended for:
- coaching centers
- software training institutes
- skills academies

Defaults:
- institution_type = training_institute
- academic_structure = batch_based
- attendance = session-based
- modules enabled:
  - students
  - attendance
  - fees
  - LMS
  - AI
  - communication
  - reports

Seed items:
- batch naming defaults
- LMS enabled by default
- AI learning enabled by default
- certificate template defaults

---

# 5. University Template

Recommended for:
- large multi-campus higher education environments

Defaults:
- institution_type = university
- academic_structure = semester
- modules enabled:
  - students
  - staff
  - academics
  - attendance
  - exams
  - fees
  - library
  - communication
  - HR
  - reports
  - dashboards

Seed items:
- multi-campus defaults
- role expansion
- deeper governance defaults

---

# 6. Blank Template

Recommended for:
- complex custom setups
- implementation partners

Defaults:
- institution shell only
- minimal modules enabled
- manual setup expected

---

# 7. Clone Template

Recommended for:
- institutions similar to an existing tenant
- franchise or chain models

Defaults:
- clone selected setup areas
- regenerate tenant-specific values
- reset branding and admin credentials