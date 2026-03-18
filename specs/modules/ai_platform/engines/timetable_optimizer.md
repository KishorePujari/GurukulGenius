# Timetable Optimizer

The Timetable Optimizer is an AI-driven engine that automatically generates and optimizes class schedules.

It ensures:

- no conflicts
- balanced teacher workload
- optimal subject distribution
- efficient resource usage (rooms, labs)
- compliance with institutional rules

---

# Purpose

Replace manual timetable creation with:

constraint-driven → optimized → explainable schedule generation

---

# Inputs

---

## Academic Structure

- courses
- classes
- subjects
- sections
- academic calendar
- working days
- periods per day

---

## Subject Constraints

- required periods per subject per week
- subject priority (core vs optional)
- preferred time slots (e.g., math in morning)

---

## Teacher Constraints

- teacher-subject mapping
- teacher availability
- max periods per day
- max periods per week
- preferred working hours
- leave/absence schedules

---

## Room Constraints

- classroom capacity
- lab availability
- subject-room mapping (e.g., science lab)
- shared resources

---

## Institutional Rules

- no consecutive heavy subjects
- break periods
- lunch timing
- special periods (assembly, sports)
- elective grouping rules

---

## Transport Constraints (Optional Advanced)

- bus timing alignment
- early/late class restrictions

---

# Data Sources

academics module  
staff module  
attendance/leave module  
infrastructure data  
institution configuration  

---

# Optimization Goals

The engine must optimize:

- zero scheduling conflicts
- balanced teacher load
- even subject distribution
- minimal idle periods
- efficient room usage
- compliance with rules

---

# Output Model

```json
{
  "status": "SUCCESS | PARTIAL | FAILED",
  "conflicts": [],
  "suggestions": [],
  "optimized_schedule": []
}
Example Output
{
  "class_id": "C10-A",
  "day": "MONDAY",
  "periods": [
    { "period": 1, "subject": "Math", "teacher": "T1", "room": "R1" },
    { "period": 2, "subject": "English", "teacher": "T2", "room": "R1" }
  ]
}
Conflict Detection

The engine must detect:

teacher double booking

room conflicts

subject over-allocation

missing required periods

teacher overload

invalid constraints

Conflict Output
{
  "conflicts": [
    {
      "type": "TEACHER_CONFLICT",
      "description": "Teacher T1 assigned to two classes at same time",
      "severity": "HIGH"
    }
  ]
}
Suggestion Engine

When conflicts exist, provide suggestions:

swap periods

assign alternate teacher

change time slot

adjust subject distribution

Modes of Operation
1. Auto Generate

full timetable generation from scratch

2. Assisted Mode

system suggests improvements

user confirms changes

3. Manual + AI Assist

user creates schedule

AI detects and fixes conflicts

Triggers
User-triggered

generate timetable button

optimize timetable button

Event-driven

teacher leave added

subject change

new class created

API Interface

Base:

/v1/ai/timetable

POST /generate

Generate timetable

POST /optimize

Optimize existing timetable

GET /conflicts

Return current conflicts

Data Model
timetable_schedules

id
institution_id
class_id
day
period
subject_id
teacher_id
room_id

timetable_constraints

id
institution_id
constraint_type
constraint_value

timetable_conflicts

id
class_id
conflict_type
description
severity

timetable_versions

id
institution_id
version_name
created_at
status

UI Usage
Timetable Builder UI

drag-and-drop grid

visual conflict highlighting

AI suggestion panel

Admin Panel

generate timetable button

optimize button

conflict summary

Teacher View

personal timetable

conflict alerts

Advanced Features (Differentiator)

one-click “Auto Generate Perfect Timetable”

heatmap for teacher workload

subject distribution visualization

“what-if” simulation mode

timetable version comparison

Performance Considerations

use heuristic + constraint solving

avoid brute force

cache intermediate results

incremental optimization

Security

RBAC enforced

only admins can generate/modify

teachers can view only their schedules

Acceptance Criteria

timetable generated without conflicts

constraints respected

conflicts clearly explained

suggestions actionable

UI reflects schedule correctly

APIs work correctly

performance acceptable for large institutions