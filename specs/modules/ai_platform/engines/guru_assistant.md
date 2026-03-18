# Guru Assistant

Guru is an AI-powered conversational assistant integrated across the entire Gurukul Genius platform.

It acts as:

- a personal assistant for every user role
- a natural language interface to the system
- an intelligent query + action engine

---

# Purpose

Enable users to:

- ask questions in natural language
- get insights instantly
- perform actions without navigating screens

Goal:

Think → Ask → Act

---

# Supported Roles

Guru must behave differently based on role:

- Chairman / Founder
- Super Admin
- Campus Admin
- Principal
- Teacher
- Parent
- Student
- Finance Staff
- HR Staff
- Transport Manager
- Security

---

# Core Capabilities

---

## 1. Query Intelligence

Users can ask:

- "Show students with low attendance"
- "Which fees are overdue?"
- "Who are top performers in Class 10?"
- "Which buses are late today?"

---

## 2. Action Execution

Guru can perform actions:

- "Mark all students present"
- "Send reminder to parents"
- "Generate report card"
- "Create timetable draft"

---

## 3. Insight Generation

Guru provides insights:

- trends
- anomalies
- predictions
- recommendations

---

## 4. Navigation Assistance

Guru can guide users:

- open pages
- suggest actions
- highlight issues

---

# Input Types

- text input
- voice input (future)
- contextual queries (based on current screen)

---

# Output Model

```json
{
  "query": "",
  "response": "",
  "confidence": 0.0,
  "intent": "",
  "entities": [],
  "source_modules": [],
  "actions": [],
  "ui_navigation": {}
}
Intent Types

QUERY

ACTION

INSIGHT

NAVIGATION

Example Interaction

User:

"Show students with attendance below 75%"

Guru:

identifies intent → QUERY

calls attendance module

returns filtered list

Action Example

User:

"Send fee reminder to all overdue parents"

Guru:

identifies intent → ACTION

validates permission

triggers notification API

confirms execution

Role-Based Restrictions

Guru must respect RBAC:

parents → only their child data

teachers → only assigned classes

admins → full institution access

Unauthorized actions must be blocked with explanation.

Context Awareness

Guru should use:

current screen context

selected filters

active class/student

Example:

If teacher is on Class 5 page:

"Show weak students"

→ automatically applies Class 5 filter

Integration with AI Engines

Guru calls:

academic_risk_engine

fee_risk_engine

timetable_optimizer

remark_generator

reading_level_engine

compliance_assistant

API Interface

Base:

/v1/ai/guru

POST /query

Input:

{
  "query": "",
  "context": {}
}
Response:
{
  "response": "",
  "data": {},
  "actions": [],
  "navigation": {}
}
Data Model
guru_query_logs

id
user_id
query_text
intent
response
confidence
timestamp

guru_actions_log

id
user_id
action_type
status
result
timestamp

UI Usage
Chat Widget

floating icon (bottom corner)

expandable chat window

Dashboard Integration

quick query input

suggested queries

Voice Mode (Future)

speech-to-text input

audio response

Suggested Queries (Smart Prompts)

System should suggest:

“View attendance summary”

“Check fee dues”

“Show top performers”

“Generate timetable”

Error Handling

unclear query → ask clarification

unsupported query → fallback response

failed action → show reason

Security & Privacy

enforce RBAC strictly

no cross-tenant data exposure

sensitive actions require confirmation

audit all queries and actions

Advanced Features (Differentiator)

multi-language support (English, Kannada, Telugu, Hindi)

proactive suggestions (“3 students are at high risk”)

auto insights on dashboard

conversational workflows

Acceptance Criteria

understands natural queries

executes permitted actions

respects RBAC

returns correct data

integrates with modules

logs all interactions

handles errors gracefully