# Dashboards Module Data Model

## dashboard_definitions

Fields:
- id
- dashboard_code
- dashboard_name
- role_code
- scope_type
- default_module_tab
- status
- created_at
- updated_at

Purpose:
Defines role-aware dashboard shells.

---

## dashboard_tabs

Fields:
- id
- dashboard_definition_id
- tab_code
- tab_name
- sort_order
- status
- created_at
- updated_at

Purpose:
Defines module tabs inside a dashboard.

---

## dashboard_widgets

Fields:
- id
- dashboard_tab_id
- widget_code
- widget_name
- widget_type
- module_code
- chart_type nullable
- data_source_key
- drilldown_target nullable
- filter_schema_json nullable
- empty_state_config_json nullable
- sort_order
- status
- created_at
- updated_at

Purpose:
Defines widgets available on dashboard tabs.

---

## dashboard_widget_role_visibility

Fields:
- id
- widget_code
- role_code
- is_visible
- created_at
- updated_at

Purpose:
Optional per-role visibility overrides.

---

## dashboard_user_preferences

Fields:
- id
- institution_id
- user_id
- default_dashboard_code
- default_tab_code nullable
- saved_filter_json nullable
- widget_layout_json nullable
- created_at
- updated_at

Purpose:
Stores user dashboard preferences.

---

## dashboard_summary_cache

Fields:
- id
- institution_id
- campus_id nullable
- dashboard_code
- tab_code
- widget_code
- summary_key
- summary_payload_json
- summary_period_key nullable
- computed_at
- expires_at nullable

Purpose:
Caches widget summaries and graph payloads.

---

## dashboard_drilldown_logs

Fields:
- id
- institution_id
- user_id
- widget_code
- drilldown_target
- filter_snapshot_json
- created_at

Purpose:
Tracks dashboard drilldown usage and audit.