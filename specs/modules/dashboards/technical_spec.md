# Dashboards Module Technical Spec

## Technical Goals

- Dashboard is the default landing page
- Use a shared shell and widget framework
- Support role-aware module tabs
- Support KPI drilldowns
- Support dashboard personalization
- Keep heavy analytics performant

## Backend Surface

Recommended route:
- dashboard.ts

Service areas:
- landing dashboard resolution
- widget configuration
- widget data loaders
- KPI summary services
- graph/trend services
- ranking services
- exception queue services
- personalization services

## Widget Framework Direction

Dashboards should be widget-driven.

Each widget should define:
- widget_code
- widget_type
- module_code
- role_visibility
- default_position
- data_source_key
- chart_type if applicable
- filter schema
- drilldown target
- empty_state_config

## Performance Rules

- use summary/cache tables for dashboard-heavy queries
- avoid heavy live joins for all widgets on every load
- widgets should support independent loading where useful
- dashboard filters must be scoped and indexed
- map widgets must use optimized transport summary feeds

## Scope Rules

Dashboard data must always be:
- tenant scoped
- role scoped
- profile scoped
- feature-flag aware

## Navigation Rules

The shell provides:
- top workspace tabs
- left navigation rail
- utility actions
- profile/campus switcher

Dashboard pages should not redefine shell logic.