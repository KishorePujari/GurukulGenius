# Dashboard Widget Catalog

This document defines the standard widget categories, metadata, and expected behavior for dashboard widgets.

It expands the widget-driven architecture defined in the dashboard module.

---

# 1. Purpose

The widget catalog ensures that dashboard widgets are:

- reusable
- configurable
- role-aware
- drilldown-capable
- visually consistent
- easy for Codex to implement

---

# 2. Standard Widget Types

## KPI_CARD
Used for headline numbers.

Examples:
- total students
- attendance %
- total collected
- active vehicles
- unread notifications

Fields:
- title
- value
- secondary value/trend
- icon optional
- severity optional
- drilldown target optional

---

## TREND_CHART
Used for time-series movement.

Examples:
- attendance trend
- fee collection trend
- payroll variance trend
- reading engagement trend

Fields:
- chart_type
- x_axis
- y_axis
- comparison series optional
- drilldown optional

---

## DONUT_OR_RADIAL
Used for composition or completion.

Examples:
- attendance completion
- result publication readiness
- compliance status split

---

## COMPARISON_PANEL
Used for comparing campuses, classes, departments, or sections.

Examples:
- campus fee collection comparison
- department staffing comparison
- section performance comparison

---

## RANKING_LIST
Used for top/bottom performance lists.

Examples:
- top readers
- lowest attendance students
- top fee overdue classes
- best performing sections

---

## EXCEPTION_QUEUE
Used for pending or risky items needing action.

Examples:
- correction requests pending
- high-risk students
- expiring compliance items
- failed notifications

---

## MAP_WIDGET
Used where location is relevant.

Examples:
- live fleet map
- campus incident map
- geofenced transport alerts

---

## QUICK_ACTION_PANEL
Used for high-frequency actions.

Examples:
- mark attendance
- generate invoices
- approve leave
- open Guru with suggested query

---

## AI_INSIGHT_CARD
Used for explainable AI-driven summaries.

Examples:
- academic risk cluster
- fee risk summary
- compliance trend warning
- timetable overload insight

---

# 3. Widget Metadata Standard

Each widget should define:

- widget_code
- widget_name
- widget_type
- module_code
- chart_type nullable
- role_visibility
- default_position
- data_source_key
- drilldown_target nullable
- filter_schema_json nullable
- empty_state_config_json nullable
- refresh_mode
- is_exportable
- status

---

# 4. Widget Refresh Modes

Suggested values:
- LOAD_ON_TAB_OPEN
- LOAD_ON_FILTER_CHANGE
- MANUAL_REFRESH_ONLY
- LIVE_POLLING
- MIXED

Examples:
- KPI card -> LOAD_ON_TAB_OPEN + LOAD_ON_FILTER_CHANGE
- live fleet map -> LIVE_POLLING
- heavy export summary -> MANUAL_REFRESH_ONLY

---

# 5. Widget Catalog by Dashboard Tab

## Overview Tab
Recommended widgets:
- total_students_kpi
- total_staff_kpi
- attendance_today_kpi
- fee_collection_today_kpi
- active_alerts_kpi
- growth_trend_chart
- campus_comparison_panel
- ai_summary_card

## Attendance Tab
Recommended widgets:
- attendance_completion_kpi
- teachers_covered_kpi
- attendance_sessions_kpi
- completion_donut
- teacher_compliance_trend
- low_attendance_students_exception
- class_heatmap
- top_compliance_ranking

## Finance Tab
Recommended widgets:
- total_billed_kpi
- total_collected_kpi
- outstanding_amount_kpi
- overdue_invoices_kpi
- fee_collection_trend
- aging_chart
- payment_mode_split
- fee_risk_ai_card
- overdue_list_exception

## Workforce Tab
Recommended widgets:
- active_staff_kpi
- leave_pending_kpi
- payroll_ready_kpi
- tax_proof_pending_kpi
- teaching_non_teaching_split
- department_staffing_chart
- appraisal_progress_exception
- overloaded_staff_ai_card

## Transport Tab
Recommended widgets:
- active_vehicles_kpi
- trips_in_progress_kpi
- delayed_trips_kpi
- students_onboard_kpi
- compliance_expiring_kpi
- live_fleet_map
- delayed_trip_exception
- transport_incident_exception

## Communication Tab
Recommended widgets:
- unread_items_kpi
- delivery_success_kpi
- failed_notifications_kpi
- broadcasts_in_progress_kpi
- circular_ack_rate_kpi
- communication_queue_exception
- sos_event_summary

## AI Insights Tab
Recommended widgets:
- academic_risk_summary
- fee_risk_summary
- timetable_conflict_ai_summary
- compliance_ai_summary
- reading_growth_summary
- recommended_interventions_list

---

# 6. Drilldown Rules

Widgets may define:
- list drilldown
- detail drilldown
- module page drilldown
- external report drilldown

Examples:
- low_attendance_students_exception -> attendance student list
- outstanding_amount_kpi -> fee overdue list
- compliance_expiring_kpi -> compliance dashboard

---

# 7. Visual Priority Rules

Highest priority widgets:
- KPI_CARD
- AI_INSIGHT_CARD
- EXCEPTION_QUEUE

Medium priority:
- TREND_CHART
- COMPARISON_PANEL
- RANKING_LIST

Specialized priority:
- MAP_WIDGET
- QUICK_ACTION_PANEL

---

# 8. Widget Personalization Rules

Where allowed, users may:
- reorder widgets
- hide optional widgets
- save preferred filters
- choose default module tab

Users should not be able to:
- break required compliance widgets
- override RBAC-controlled visibility
- expose hidden widgets from other roles

---

# 9. Non-Negotiable Rules

- all widgets must be role-aware
- all widgets must support tenant-safe data loading
- all clickable widgets must define drilldown target
- empty-state behavior must be defined
- heavy widgets should support smart loading
- AI widgets must include explainable summaries