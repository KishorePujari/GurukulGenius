# API Test Checklist (Curl Ready)

This checklist is aligned to current backend routing in `api/src/server.ts`.

## 0) Prerequisites
- API running: `npm run dev` inside `/Users/kp020987/Documents/Gurukul Genius/api`
- Base URL: `http://localhost:3000`
- Test user: `9999999999 / Admin@123` (or any valid credentials)

Set local shell variables:

```bash
BASE="http://localhost:3000"
TOKEN="<PASTE_TOKEN_AFTER_LOGIN>"
INST_ID="<institution_uuid>"
CAMPUS_ID="<campus_uuid>"
COURSE_ID="<course_uuid>"
SECTION_ID="<campus_course_section_uuid>"
ACADEMIC_YEAR_ID="<academic_year_uuid>"
USER_ID="<user_uuid>"
STAFF_ID="<staff_uuid>"
STUDENT_ID="<student_uuid>"
```

---

## 1) Health + Auth

### 1.1 Health
```bash
curl "$BASE/v1/health"
curl "$BASE/v1/ready"
```

### 1.2 Login (Password)
```bash
curl -X POST "$BASE/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"mobile":"9999999999","password":"Admin@123"}'
```
Copy `token` from response and set `TOKEN`.

### 1.3 Context
```bash
curl "$BASE/v1/auth/me/context?token=$TOKEN"
curl "$BASE/v1/auth/me/effective-access?token=$TOKEN"
```

---

## 2) Institution + Campus

```bash
curl "$BASE/v1/institution/institutions?token=$TOKEN&page=1&pageSize=20"
curl "$BASE/v1/institution/campuses?token=$TOKEN&institutionId=$INST_ID&page=1&pageSize=20"
curl "$BASE/v1/institution/academic-years?token=$TOKEN&institutionId=$INST_ID&page=1&pageSize=20"
```

Upsert institution:
```bash
curl -X POST "$BASE/v1/institution/institutions/upsert" \
  -H "Content-Type: application/json" \
  -d '{"token":"'"$TOKEN"'","institutionId":"'"$INST_ID"'","name":"Test Institution","isActive":true}'
```

---

## 3) Master Data

```bash
curl "$BASE/v1/masters/catalog?token=$TOKEN&type=boards&page=1&pageSize=20"
curl "$BASE/v1/masters/catalog?token=$TOKEN&type=courses&page=1&pageSize=20&institutionId=$INST_ID"
curl "$BASE/v1/masters/catalog?token=$TOKEN&type=subjects&page=1&pageSize=20&institutionId=$INST_ID"
```

Upsert sample catalog item:
```bash
curl -X POST "$BASE/v1/masters/catalog/upsert" \
  -H "Content-Type: application/json" \
  -d '{"token":"'"$TOKEN"'","type":"departments","name":"Science","isActive":true,"institutionId":"'"$INST_ID"'"}'
```

---

## 4) Users + RBAC

```bash
curl "$BASE/v1/auth/users/institutions?token=$TOKEN"
curl "$BASE/v1/auth/users/roles?token=$TOKEN&institutionId=$INST_ID"
curl "$BASE/v1/auth/users/campuses?token=$TOKEN&institutionId=$INST_ID"
curl "$BASE/v1/auth/users?token=$TOKEN&institutionId=$INST_ID&page=1&pageSize=20"
```

Security matrix and capabilities:
```bash
curl "$BASE/v1/security/capabilities?token=$TOKEN&institutionId=$INST_ID"
curl "$BASE/v1/security/rbac/matrix?token=$TOKEN&institutionId=$INST_ID"
```

---

## 5) Staff / HR

```bash
curl "$BASE/v1/hr-staff/lookups?token=$TOKEN&institutionId=$INST_ID"
curl "$BASE/v1/hr-staff/staff?token=$TOKEN&institutionId=$INST_ID&page=1&pageSize=20"
curl "$BASE/v1/hr-staff/leave/policies?token=$TOKEN&institutionId=$INST_ID&page=1&pageSize=20"
curl "$BASE/v1/hr-staff/tasks?token=$TOKEN"
```

---

## 6) Students

```bash
curl "$BASE/v1/students/lookups?token=$TOKEN&institutionId=$INST_ID"
curl "$BASE/v1/students/list?token=$TOKEN&institutionId=$INST_ID&page=1&pageSize=20"
curl "$BASE/v1/students/sensitive?token=$TOKEN&institutionId=$INST_ID&studentId=$STUDENT_ID"
```

---

## 7) Academics

```bash
curl "$BASE/v1/academics/sections?token=$TOKEN&institutionId=$INST_ID&page=1&pageSize=20"
curl "$BASE/v1/academics/teacher-candidates?token=$TOKEN&institutionId=$INST_ID&campusId=$CAMPUS_ID"
curl "$BASE/v1/academics/section-assignments?token=$TOKEN&institutionId=$INST_ID&page=1&pageSize=20"
curl "$BASE/v1/academics/course-subject-mappings?token=$TOKEN&institutionId=$INST_ID&courseId=$COURSE_ID"
```

---

## 8) Attendance (Core)

Lookups + policies:
```bash
curl "$BASE/v1/attendance/lookups?token=$TOKEN&institutionId=$INST_ID"
curl "$BASE/v1/attendance/policies?token=$TOKEN&institutionId=$INST_ID&page=1&pageSize=20"
curl "$BASE/v1/attendance/policies/effective?token=$TOKEN&institutionId=$INST_ID&campusCourseSectionId=$SECTION_ID&attendanceDate=2026-03-15"
```

Upsert session:
```bash
curl -X POST "$BASE/v1/attendance/sessions/upsert" \
  -H "Content-Type: application/json" \
  -d '{
    "token":"'"$TOKEN"'",
    "institutionId":"'"$INST_ID"'",
    "campusCourseSectionId":"'"$SECTION_ID"'",
    "attendanceDate":"2026-03-15",
    "entries":[{"studentId":"'"$STUDENT_ID"'","status":"PRESENT"}]
  }'
```

Review and analytics:
```bash
curl "$BASE/v1/attendance/sessions?token=$TOKEN&institutionId=$INST_ID&campusCourseSectionId=$SECTION_ID&fromDate=2026-03-01&toDate=2026-03-31&page=1&pageSize=200"
curl "$BASE/v1/attendance/compliance?token=$TOKEN&institutionId=$INST_ID&month=2026-03"
curl "$BASE/v1/attendance/reports?token=$TOKEN&institutionId=$INST_ID&reportType=MONTHLY_REGISTER&page=1&pageSize=20"
```

Leaves and corrections:
```bash
curl "$BASE/v1/attendance/leaves?token=$TOKEN&institutionId=$INST_ID&page=1&pageSize=20"
curl "$BASE/v1/attendance/corrections?token=$TOKEN&institutionId=$INST_ID&page=1&pageSize=20"
```

---

## 9) Notifications + Communication

Health/status:
```bash
curl "$BASE/v1/notifications/health?token=$TOKEN"
curl "$BASE/v1/notifications/status?token=$TOKEN"
```

Inbox and preferences:
```bash
curl "$BASE/v1/notifications/inbox?token=$TOKEN&page=1&pageSize=20"
curl "$BASE/v1/notifications/preferences?token=$TOKEN"
```

Send message:
```bash
curl -X POST "$BASE/v1/notifications/send" \
  -H "Content-Type: application/json" \
  -d '{"token":"'"$TOKEN"'","message":"Test notification","priority":"NORMAL","channels":["IN_APP"]}'
```

Templates (supported aliases):
```bash
curl "$BASE/v1/api/templates?token=$TOKEN"
curl -X POST "$BASE/v1/api/templates" \
  -H "Content-Type: application/json" \
  -d '{"token":"'"$TOKEN"'","templateKey":"demo.test","channel":"IN_APP","language":"en","body":"Hello {{name}}"}'
```

---

## 10) Dashboard / Fees / Transport / Bot

```bash
curl "$BASE/v1/dashboard?token=$TOKEN"
curl "$BASE/v1/fees?token=$TOKEN"
curl "$BASE/v1/transport?token=$TOKEN"
curl -X POST "$BASE/v1/bot/ask" -H "Content-Type: application/json" -d '{"token":"'"$TOKEN"'","question":"How to mark attendance?"}'
```

---

## 11) Expected Error Cases (must verify)
- Missing token -> `400` or `401`
- Invalid UUID in scoped queries -> `400`
- Unauthorized role action -> `403`
- Invalid payload schema -> `400` with validation error details

---

## 12) Test Completion Criteria
- All module smoke endpoints respond with `ok: true` for authorized context.
- No cross-institution leakage in list endpoints.
- Attendance upsert -> review -> compliance consistency verified.
- Notification send appears in inbox/report pipeline.
