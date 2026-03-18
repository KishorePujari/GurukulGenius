# AI Orchestrator

The orchestrator coordinates AI engine execution across the system.

It determines:

- which engine to call
- when to call
- what inputs to pass
- how to combine outputs

---

# Invocation Types

## 1. Event-driven

Triggered by system events.

Examples:

attendance updated → academic risk engine  
exam results published → academic risk engine  
fee overdue → fee risk engine  
book reading progress → reading level engine  

---

## 2. Scheduled Jobs

Periodic execution.

Examples:

daily academic risk recalculation  
daily fee risk scoring  
weekly reading level update  
daily compliance checks  

---

## 3. User-triggered

Manual execution.

Examples:

teacher requests student insights  
admin runs timetable optimization  
parent asks Guru assistant  

---

# Engine Routing

## Academic Risk Engine

Triggered by:

attendance updates  
exam results  
assignment completion  

---

## Fee Risk Engine

Triggered by:

invoice creation  
overdue events  
payment failures  

---

## Reading Level Engine

Triggered by:

reading sessions  
comprehension tests  
vocabulary updates  

---

## Timetable Optimizer

Triggered by:

timetable creation request  
manual optimization request  

---

## Remark Generator

Triggered by:

report card generation  
teacher request  

---

## Guru Assistant

Triggered by:

user queries  

---

## Compliance Assistant

Triggered by:

daily compliance scan  
policy violation events  

---

# Orchestration Rules

- avoid duplicate processing
- batch similar tasks
- prioritize real-time requests
- fallback to cached results if needed

---

# Output Handling

Outputs are:

- stored in database (optional)
- sent to dashboards
- sent as notifications
- used in UI rendering

---

# Error Handling

- retry failed jobs
- log errors
- fallback to last known result
- notify admin for critical failures

---

# Performance Strategy

- async processing for heavy tasks
- queue-based execution
- rate limiting for AI calls
- caching for repeated queries