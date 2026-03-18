# Dashboards API Contracts

Base:
`/v1/dashboard`

## Landing and Tab Metadata

### GET /landing
Return dashboard landing metadata for current user.

Returns:
- active dashboard
- top workspace tabs
- visible module tabs
- default selected tab
- utility config

### GET /tabs
Return visible dashboard tabs for current user.

---

## Widget Definitions

### GET /widgets
Return widget definitions for selected dashboard/tab.

Filters:
- dashboard_code
- tab_code

---

## Widget Data

### GET /widgets/{widgetCode}/data
Return data payload for a widget.

Supports:
- institution_id (if allowed by role)
- campus_id
- academic_year_id
- month/date range
- program_id
- class_id
- other widget-specific filters

### GET /widgets/{widgetCode}/drilldown
Return drilldown data/list for selected widget.

---

## Dashboard Personalization

### GET /preferences
Get current user dashboard preferences.

### POST /preferences/upsert
Create or update dashboard preferences.

---

## Module Dashboards

### GET /attendance
Return attendance dashboard payload.

### GET /academics
Return academics dashboard payload.

### GET /finance
Return finance dashboard payload.

### GET /operations
Return operations dashboard payload.

### GET /transport
Return transport dashboard payload.

### GET /hr
Return workforce/payroll dashboard payload.

### GET /communication
Return communication dashboard payload.

### GET /ai-insights
Return AI insights dashboard payload.