# Compliance Assistant

The Compliance Assistant is an AI engine that continuously monitors the system for policy violations, missing actions, and expiring compliance requirements.

It helps:

- administrators stay compliant
- prevent operational risks
- automate monitoring of critical rules
- ensure timely action on important items

---

# Purpose

Detect issues proactively and guide users to resolve them.

Goal:

monitor → detect → explain → act

---

# Compliance Areas Covered

---

## 1. Transport Compliance

- driver license expiry
- vehicle pollution certificate expiry
- insurance expiry
- route violations
- unsafe driving patterns

---

## 2. Staff & HR Compliance

- missing documents (ID, certificates)
- pending tax proof submission
- incorrect payroll setup
- leave policy violations
- contract expiry

---

## 3. Academic Compliance

- attendance not marked
- missing attendance approvals
- incomplete syllabus coverage
- missing lesson plans

---

## 4. Student Compliance

- missing documents (Aadhaar, certificates)
- incomplete admission records
- unpaid mandatory fees

---

## 5. Visitor & Security Compliance

- unverified visitor entries
- unauthorized pickups
- missing exit logs
- unusual access patterns

---

## 6. Financial Compliance

- overdue payments
- unapproved discounts
- mismatched ledger entries
- audit inconsistencies

---

## 7. System Configuration Compliance

- missing mandatory master data
- incomplete setup (courses, classes, subjects)
- notification templates not configured
- role permissions misconfigured

---

# Inputs

- transport module
- HR module
- attendance module
- finance module
- visitor module
- master data
- system configuration

---

# Output Model

```json
{
  "issue_type": "",
  "severity": "LOW | MEDIUM | HIGH",
  "entity": "",
  "description": "",
  "detected_at": "",
  "deadline": "",
  "recommended_action": "",
  "status": "OPEN | IN_PROGRESS | RESOLVED"
}
```
# Severity Levels

LOW
→ informational

MEDIUM
→ requires attention

HIGH
→ urgent action required

# Example Issues
## Example 1: Transport
{
  "issue_type": "DRIVER_LICENSE_EXPIRY",
  "severity": "HIGH",
  "entity": "Driver: Ramesh",
  "description": "Driving license expires in 5 days",
  "deadline": "2026-03-25",
  "recommended_action": "Renew license immediately"
}
## Example 2: Academic
{
  "issue_type": "ATTENDANCE_MISSING",
  "severity": "MEDIUM",
  "entity": "Class 8A",
  "description": "Attendance not marked for today",
  "recommended_action": "Mark attendance before end of day"
}
## Example 3: Finance
{
  "issue_type": "UNAPPROVED_DISCOUNT",
  "severity": "HIGH",
  "entity": "Student ID 123",
  "description": "Discount applied without approval",
  "recommended_action": "Review and approve/reject"
}
# Triggers
## Event-driven

new record created

status change

policy violation

## Scheduled

daily compliance scan

weekly deep audit

# Detection Logic

The engine must:

evaluate rules

check thresholds

detect anomalies

validate required fields

compare expected vs actual state

# Rule Engine

Compliance rules must be:

configurable

tenant-specific

extendable

Example:

{
  "rule": "driver_license_expiry",
  "threshold_days": 30,
  "severity": "HIGH"
}
# API Interface

Base:
/v1/ai/compliance

GET /issues
Returns list of compliance issues

GET /summary
Returns aggregated compliance summary

POST /resolve
Mark issue as resolved

# Data Model
## compliance_issues

id
institution_id
issue_type
severity
entity_type
entity_id
description
detected_at
deadline
status

## compliance_rules

id
institution_id
rule_name
config_json
active

## compliance_history

id
issue_id
status
updated_by
timestamp

# UI Usage
## Admin Dashboard

compliance summary card

high severity alerts

quick actions

## Dedicated Compliance Screen

filter by severity

filter by module

status tracking

## Guru Integration

Guru can answer:
"Show compliance issues"
"What needs attention today?"

# Notifications

push alerts for HIGH severity

daily summary notification

escalation reminders

# Advanced Features (Differentiator)

predictive compliance alerts

auto-escalation workflows

compliance score per institution

compliance trend analytics

auto-reminders before expiry

# Security

restricted to admin roles

full audit logging

tenant isolation enforced

# Acceptance Criteria

issues detected correctly

severity assigned correctly

recommendations generated

UI displays issues properly

APIs return accurate data

RBAC enforced

tenant isolation enforced