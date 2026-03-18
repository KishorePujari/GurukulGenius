# Fee Risk Engine

The Fee Risk Engine predicts the likelihood of delayed or missed fee payments for students.

This engine helps:

- institutions improve fee collection efficiency
- finance teams prioritize follow-ups
- automate reminders intelligently
- reduce overdue payments
- forecast revenue risk

---

# Purpose

Identify students/families who are likely to:

- delay payment
- partially pay
- default on fees

The goal is:

predict → prioritize → act → collect

---

# Inputs

The engine uses financial and behavioral signals.

---

## Payment History

- on-time payment rate
- delayed payments count
- average delay days
- missed payments
- historical overdue patterns

---

## Current Fee Status

- total outstanding amount
- overdue amount
- days overdue
- installment-based vs full payment

---

## Family Billing Behavior

- sibling fee accounts
- family payment grouping
- payment prioritization patterns

---

## Discounts & Concessions

- granted discounts
- special approvals
- past financial assistance

---

## Reminder Interaction

- response to reminders
- payment after reminder (lag time)
- ignored reminders

---

## Payment Method Signals

- online payment success/failure
- cheque bounce history
- preferred payment mode

---

## Economic / Behavioral Signals (Optional Future)

- seasonal delays (festivals, etc.)
- fee cycle patterns
- income category (if available)

---

# Data Sources

fees module  
payments module  
discount approvals  
notification system  
student-family linkage  

---

# Risk Indicators

The engine detects:

- repeated late payments
- increasing delay trend
- high outstanding balance
- multiple overdue invoices
- ignored reminders
- partial payment patterns

---

# Risk Score Model

```json
{
  "score": 0.0,
  "level": "LOW | MEDIUM | HIGH",
  "confidence": 0.0,
  "reasons": [],
  "recommended_actions": []
}
Scoring Logic (Example)

Weights:

payment_history → 30%
overdue_amount → 25%
delay_trend → 15%
reminder_response → 15%
family_behavior → 15%

Risk Levels

LOW
→ expected to pay on time

MEDIUM
→ possible delay

HIGH
→ high probability of non-payment

Explanation Engine

Example:

{
  "reasons": [
    "Payment delayed in last 3 cycles",
    "Outstanding amount exceeds threshold",
    "No response to last 2 reminders"
  ]
}
Recommended Actions

Examples:

send reminder (soft)

send reminder (urgent)

notify admin

schedule call follow-up

allow partial payment option

escalate to finance team

Smart Reminder Strategy

Instead of generic reminders:

LOW risk
→ normal reminders

MEDIUM risk
→ early reminders

HIGH risk
→ frequent + multi-channel reminders

Channels:

app notification

SMS

WhatsApp

email

Output Consumers
Finance Dashboard

high-risk students list

total at-risk revenue

overdue distribution

Admin Dashboard

collection forecast

risk segmentation

Notification System

intelligent reminder scheduling

Parent App

contextual payment nudges

Triggers
Event-driven

invoice creation

payment failure

overdue event

Scheduled

daily risk calculation

weekly trend analysis

API Interface

Base:

/v1/ai/fee-risk

GET /student/{studentId}

Returns fee risk for student.

GET /class/{classId}

Returns fee risk list.

GET /institution/{institutionId}

Returns aggregated insights.

Data Model
fee_risk_scores

id
institution_id
student_id
risk_score
risk_level
confidence_score
last_calculated_at

fee_risk_factors

id
student_id
factor_type
factor_value
impact_score

fee_risk_history

id
student_id
risk_score
risk_level
timestamp

UI Usage
Dashboard

at-risk revenue card

high-risk student list

overdue trend chart

Finance Panel

filter by risk level

prioritize follow-up

Parent View

contextual nudges

payment reminders

Performance Considerations

async processing

caching for dashboards

incremental recalculation

Security & Privacy

financial data is sensitive

only authorized roles can view

parent sees only own data

strict tenant isolation

Acceptance Criteria

risk scores generated correctly

reasons are explainable

recommendations generated

dashboards reflect correct data

APIs respond correctly

RBAC enforced

tenant isolation enforced