# Dashboard & Insights — API Contracts

## Dashboard
Base: `/v1/dashboard`
- `GET /`

## Insights dependencies
- Attendance insights rely on `/v1/attendance/compliance` and `/v1/attendance/reports`.
- Communication insights rely on `/v1/notifications/reports`.

## Notes
- Dashboard currently aggregates module slices; some cards are still mock/fallback where domain data is pending.
