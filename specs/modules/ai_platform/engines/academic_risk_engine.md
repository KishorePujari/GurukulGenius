# Academic Risk Engine

The Academic Risk Engine predicts students who are at risk of poor academic performance.

This engine helps:

- teachers identify weak students early
- parents take corrective action
- institutions improve academic outcomes
- AI tutor personalize learning paths

---

# Purpose

Detect academic risk before final exams using continuous signals.

The goal is:

early detection → intervention → improvement

---

# Inputs

The engine uses multi-source data.

## Attendance Signals
- attendance_percentage
- consecutive_absences
- late_arrivals
- attendance_trend

---

## Exam Performance
- subject-wise marks
- overall marks
- trend across exams
- fail/pass status
- percentile ranking

---

## Assignment & Homework
- submission_rate
- late_submissions
- missing assignments
- quality score (if available)

---

## LMS Engagement
- login frequency
- time spent learning
- lesson completion rate
- quiz participation

---

## Reading Intelligence (Integration)
- reading_level
- reading engagement
- comprehension score

---

## Behavioral Signals (Optional Future)
- disciplinary records
- teacher remarks
- classroom participation

---

# Data Sources

attendance module  
exams module  
LMS module  
library (reading engine)  
student profile  
teacher inputs  

---

# Risk Indicators

The engine detects patterns such as:

- low attendance + low marks
- declining performance trend
- high absenteeism in key subjects
- incomplete assignments
- low LMS engagement
- poor reading comprehension

---

# Risk Score Model

Output:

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

attendance_score → 25%
exam_score → 30%
assignment_score → 15%
LMS_engagement → 15%
reading_level → 15%

Example Calculation:

If:

attendance low
marks low
assignments missing

Then:

risk_score increases significantly.

Risk Levels

LOW
→ student performing normally

MEDIUM
→ attention needed

HIGH
→ immediate intervention required

Explanation Engine

The system must explain WHY a student is at risk.

Example:

{
  "reasons": [
    "Attendance below 70%",
    "Math marks declining over last 3 exams",
    "Low homework submission rate"
  ]
}
Recommended Actions

The engine suggests actions.

Examples:

assign extra practice

schedule teacher intervention

notify parent

assign AI learning plan

suggest reading material

Output Consumers
Teacher Dashboard

risk students list

subject-wise risk breakdown

actionable insights

Parent Dashboard

child performance alerts

improvement suggestions

Student Profile 360

risk indicator

historical trend

AI Tutor

personalize learning path

adjust difficulty

Triggers
Event-driven

after attendance update

after exam results

after assignment submission

Scheduled

daily risk recalculation

weekly deep analysis

API Interface

Base:

/v1/ai/academic-risk

GET /student/{studentId}

Returns risk score and details.

GET /class/{classId}

Returns list of students with risk scores.

GET /institution/{institutionId}

Returns aggregated risk insights.

Data Model
academic_risk_scores

id
institution_id
student_id
risk_score
risk_level
confidence_score
last_calculated_at

academic_risk_factors

id
student_id
factor_type
factor_value
weight
impact_score

academic_risk_history

id
student_id
risk_score
risk_level
timestamp

UI Usage
Dashboard Cards

number of high-risk students

trend of risk levels

Student Profile

risk badge

reasons

recommendations

Teacher Panel

sortable risk list

filter by subject/class

Performance Considerations

calculations should be async

caching for dashboard queries

incremental updates instead of full recompute

Security & Privacy

student data is sensitive

only authorized roles can view risk

parents see only their child

data must follow tenant isolation

Acceptance Criteria

The engine is complete when:

risk score is generated for each student

risk reasons are explainable

recommendations are generated

dashboard shows correct data

APIs return correct results

performance is within acceptable limits

RBAC enforced

tenant isolation enforced