# Student Profile 360

This document defines the unified student-centric profile model for Gurukul Genius.

The Student Profile 360 is the consolidated, role-aware, longitudinal view of a student across ERP, LMS, AI Learning, life skills, communication, and operational systems.

It is one of the most important differentiators in the platform.

Instead of treating attendance, fees, exams, learning, transport, and behavior as disconnected modules, the system should bring them together into one coherent student story.

---

# 1. Purpose

The Student Profile 360 should provide a complete view of the student across:

- identity
- academics
- attendance
- fees
- communication
- transport
- health
- behavior
- documents
- AI learning profile
- vocabulary growth
- reading progress
- life skills progress
- interventions
- achievements
- historical timeline

The profile should feel like:

- a single source of truth
- a powerful student intelligence layer
- a foundation for parent support, teacher action, and institutional insight

---

# 2. Design Principles

## 2.1 Child-Centric
The profile should be organized around the student, not around modules.

## 2.2 Longitudinal
The profile should preserve history across years.

## 2.3 Role-Aware
Different roles should see different slices of the profile.

## 2.4 Actionable
The profile should not only show history; it should suggest or support next actions.

## 2.5 Explainable
AI recommendations visible in the profile should explain why they exist.

---

# 3. Core Sections of Student Profile 360

## 3.1 Identity and Enrollment
Shows:
- photo
- full name
- admission number
- campus
- academic year
- class / section / batch
- program / board
- enrollment status
- joining date

## 3.2 Family / Guardian View
Shows:
- linked parents/guardians
- emergency contact
- billing contact
- pickup authorization

## 3.3 Academic Summary
Shows:
- current subjects
- current performance snapshot
- latest assessment trend
- rank/grade summary where appropriate
- exam readiness indicators

## 3.4 Attendance Summary
Shows:
- attendance percentage
- recent attendance trend
- leave history
- shortage risk
- class average comparison

## 3.5 Fees and Billing Summary
Shows:
- current due
- paid amount
- overdue invoices
- recent receipts
- concession/discount indicators

## 3.6 Transport Summary
Shows:
- route assignment
- pickup/drop stop
- vehicle info
- recent boarding/deboarding
- transport alerts if enabled

## 3.7 Health Summary
Shows:
- blood group
- allergies
- key medical notes
- immunization summary
- emergency health markers

## 3.8 Behavior and Discipline
Shows:
- behavior notes
- incidents
- recognitions
- achievements
- intervention history

## 3.9 Documents
Shows:
- submitted documents
- missing documents
- verification status

## 3.10 LMS and Learning Summary
Shows:
- assignments pending/completed
- quiz performance
- learning engagement
- content usage
- reading activity

## 3.11 AI Learning Profile
Shows:
- subject-wise estimated level
- weak areas
- strong areas
- recommended interventions
- current learning path stage
- diagnostic summary

## 3.12 Vocabulary and Reading
Shows:
- vocabulary growth
- recent mastered words
- reading level estimate
- reading completion
- comprehension trend

## 3.13 Life Skills
Shows:
- active life-skills modules
- completion progress
- strengths/interests
- financial literacy progress
- communication/self-management indicators

## 3.14 Timeline
Shows major events over time:
- admitted
- promoted
- changed class
- exam achievements
- incidents
- transport changes
- fee milestones
- AI intervention starts
- life-skills milestones

---

# 4. Role-Specific Views

## 4.1 Principal / Institution Leadership View
Should show:
- full academic and behavioral overview
- risk signals
- attendance and fee health
- intervention and performance summaries

## 4.2 Teacher View
Should show:
- class-relevant academic data
- attendance
- learning weaknesses
- behavior notes
- parent communication shortcuts
- intervention suggestions

Teachers should not automatically see all sensitive financial or medical details.

## 4.3 Parent View
Should show:
- child progress
- attendance
- fees
- transport
- learning path
- strengths and weak areas
- life-skills progress
- recommended home support

Parent view should be encouraging and understandable.

## 4.4 Student View
Should show:
- own progress
- assignments
- attendance
- achievements
- AI learning path
- vocabulary and reading
- life-skills journey

Student view should be motivating, not intimidating.

## 4.5 Operational Role View
Security / transport / finance / hostel users should see only the slices relevant to their work.

---

# 5. Student Risk and Opportunity Layer

The profile should include a smart summary layer.

## Risk Signals
- low attendance
- repeated weak topic failure
- overdue fees
- transport incidents
- high leave frequency
- unfinished learning path
- repeated homework gaps

## Opportunity Signals
- strong academic growth
- reading gains
- vocabulary gains
- life-skills completion
- positive achievements
- strong engagement

These signals should be explainable, not black-box labels.

---

# 6. Student Profile 360 Tabs

Recommended UI tabs:

- Overview
- Academics
- Attendance
- Fees
- Learning
- AI Insights
- Transport
- Health
- Behavior
- Documents
- Timeline

These can be role-aware.

---

# 7. Unified Profile Header

The profile header should always show:
- photo
- name
- class / section / program
- current status
- campus
- quick flags (attendance risk / dues / learning intervention / health alert)

This creates instant context.

---

# 8. AI in Student Profile 360

The profile should include AI-generated but explainable insight cards.

Examples:
- Weak in fractions based on last 3 assessments and practice attempts
- Reading level improving over last 30 days
- Financial literacy module completion above grade expectation
- High absenteeism likely affecting science performance

Every insight should show:
- what
- why
- suggested action

---

# 9. Parent-Friendly Interpretation Layer

Parents should not see only raw metrics.

They should also see interpreted summaries such as:
- “Your child is doing well in vocabulary growth.”
- “Math practice needs more consistency this week.”
- “Try helping with 10 minutes of reading daily.”

This should be calm, constructive, and practical.

---

# 10. Teacher Action Layer

From Student Profile 360, teachers should be able to:
- add note
- assign intervention
- open attendance detail
- open assignment detail
- send parent communication
- assign extra practice
- review AI learning path
- add achievement / behavior note

This makes the profile actionable, not just informational.

---

# 11. Timeline Model

The timeline should unify events from many modules.

Example event types:
- ADMISSION_CREATED
- CLASS_CHANGED
- PROMOTED
- ATTENDANCE_WARNING
- FEE_OVERDUE
- HOMEWORK_ASSIGNED
- QUIZ_COMPLETED
- LEARNING_PATH_GENERATED
- AI_INTERVENTION_STARTED
- LIFE_SKILL_COMPLETED
- DOCUMENT_VERIFIED
- TRANSPORT_ROUTE_CHANGED
- ACHIEVEMENT_ADDED

This becomes the student's journey log.

---

# 12. Data Model Direction

Suggested profile aggregation entities:

- student_profile_summary_cache
- student_risk_signals
- student_opportunity_signals
- student_timeline_events
- student_parent_view_summaries
- student_teacher_action_queue
- student_ai_summary_cache

These may be built from existing transactional modules and refreshed incrementally.

---

# 13. Aggregation Strategy

The Student Profile 360 should not depend only on real-time deep joins for every view.

Use:
- transactional source tables
- summary/cache tables
- event-driven updates
- periodic recomputation for AI summaries

This ensures speed and scalability.

---

# 14. Privacy and Access Rules

The Student Profile 360 must respect:

- RBAC
- tenant isolation
- sensitive field masking
- role-based section visibility

Examples:
- parent should not see internal disciplinary notes unless policy allows
- teacher should not see full bank or billing data
- finance role should not see unnecessary learning analytics
- transport role should only see transport slice

---

# 15. Dashboard Integration

The Student Profile 360 should feed dashboards and also be reachable from dashboard drilldowns.

Examples:
- low attendance widget -> student profile attendance tab
- weak maths cluster -> student profile learning tab
- overdue fee widget -> student profile fees tab

This makes dashboards truly actionable.

---

# 16. API and UI Design Guidance

The profile should be built using:
- one profile shell endpoint
- section-wise lazy loading endpoints
- role-scoped UI tabs
- summary card widgets
- timeline widget
- action launcher panel

Do not overload one endpoint with every detail.

Use:
- summary endpoint
- section endpoints
- timeline endpoint
- action endpoints

---

# 17. Recommended Core Summary Cards

At the top of the profile, show cards like:
- attendance %
- current dues
- latest exam average
- AI learning risk
- reading progress
- life-skills progress

These give quick understanding.

---

# 18. Success Criteria for Student Profile 360

The Student Profile 360 succeeds when:

- teachers can act faster
- parents understand the child better
- principals spot issues earlier
- the platform feels unified instead of fragmented
- AI recommendations become explainable and useful

---

# 19. Non-Negotiable Rules

The Student Profile 360 must:

- unify ERP + LMS + AI data around the child
- preserve longitudinal history
- be role-aware
- respect privacy
- support drilldowns and actions
- include explainable risk/opportunity insights
- support parent-friendly interpretation
- feel like a premium student intelligence workspace