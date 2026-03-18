# Shared AI Models

This file defines common structures used across all AI engines.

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
Prediction Model
{
  "prediction_type": "",
  "value": "",
  "confidence": 0.0,
  "explanation": "",
  "generated_at": ""
}
Recommendation Model
{
  "type": "",
  "title": "",
  "description": "",
  "priority": "LOW | MEDIUM | HIGH",
  "action_required": true
}
Explanation Model
{
  "summary": "",
  "detailed_reasons": [],
  "data_points": []
}
Insight Model
{
  "entity_type": "",
  "entity_id": "",
  "insight_type": "",
  "severity": "",
  "message": "",
  "recommendation": ""
}
Timetable Optimization Output
{
  "status": "",
  "conflicts": [],
  "suggestions": [],
  "optimized_schedule": []
}
Remark Model
{
  "student_id": "",
  "remark_type": "",
  "generated_text": "",
  "editable": true
}
Chat Response Model (Guru)
{
  "query": "",
  "response": "",
  "confidence": 0.0,
  "source_modules": [],
  "actions": []
}
Compliance Issue Model
{
  "issue_type": "",
  "severity": "LOW | MEDIUM | HIGH",
  "entity": "",
  "description": "",
  "deadline": "",
  "recommended_action": ""
}

General Rules

all models must include timestamps

all models must be auditable

sensitive data must not be exposed directly

outputs must be explainable