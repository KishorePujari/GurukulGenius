# Capability Dependency Rules

This document defines dependency behavior for software and institution capability toggles.

## 1. Dependency Model

Each dependency is defined as:
- source capability
- depends_on capability
- dependency type (hard/soft)

Example:
- `COMMUNICATION_CENTER` depends on `NOTIFICATIONS_CENTER`
- `LMS` depends on `ACADEMICS`

## 2. Enable Rules

When enabling a capability:
1. validate source capability exists
2. validate all hard dependencies are globally enabled
3. for tenant enable, validate all hard dependencies are tenant-enabled
4. if any hard dependency fails, deny with `DEPENDENCY_UNMET`

## 3. Disable Rules

When disabling a capability:
1. find active dependents
2. if any hard dependent is active, block with `DEPENDENCY_BLOCKED`
3. for soft dependency, allow with warning and audit note

Default platform policy:
- hard dependency violations are blocking
- no force-disable in standard UI flows

## 4. Core Capability Rules

For core capabilities:
- disable action must be blocked by default
- return `CORE_CAPABILITY_PROTECTED`
- log denied attempt in audit

## 5. Tenant Overrides + Dependencies

Tenant override can only enable a capability if:
- software/global capability is enabled
- required dependencies are enabled for that same tenant

Tenant override cannot bypass global OFF.

## 6. UX Rules

Before toggle save:
- show dependency impact summary
- show affected institutions count (for software-level changes)
- show affected dependent capabilities

On failure:
- show precise reason
- include capability code and blocking dependency

## 7. Audit Requirements

Every dependency-sensitive change must log:
- actor
- capability
- action attempted
- old/new state
- dependency result
- allow/deny status
- reason
