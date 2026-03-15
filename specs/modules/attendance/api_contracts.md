# Attendance — API Contracts

Base: `/v1/attendance`

## Lookup and policy
- `GET /lookups`
- `GET /capability-status`
- `GET /policies`
- `GET /policies/effective`
- `POST /policies/upsert`

## Sessions
- `POST /sessions/upsert`
- `GET /sessions`
- `GET /sessions/entries`

## Analytics and reports
- `GET /compliance`
- `GET /reports`

## Corrections
- `GET /corrections`
- `POST /corrections/request`
- `POST /corrections/review`

## Leaves
- `GET /leaves`
- `POST /leaves/request`
- `POST /leaves/review`

## Parent/ward
- `GET /wards`
- `GET /ward-summary`

## Request skeletons
- `POST /sessions/upsert`: `{ token, campusCourseSectionId, attendanceDate, periodNo?, entries:[{studentId,status,remarks?}] }`
- `POST /leaves/request`: `{ token, studentId, fromDate, toDate, reason, ... }`
- `POST /corrections/request`: `{ token, ...correctionPayload }`
