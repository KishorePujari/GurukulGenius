# Software Capabilities Technical Spec

## Responsibilities

This module must provide:
- capability registry storage
- feature generation logic
- dependency evaluation
- tenant override management
- effective capability checks
- audit logging

---

## Mandatory Control Model (Platform Contract)

For every capability, the platform must resolve availability in this order:

1. software/global capability state
2. institution capability override state
3. role default permission
4. institution role permission override
5. user permission override

If a capability is disabled at software level, it is disabled for everyone and cannot be re-enabled at institution level.

---

## Effective Capability Resolution

Recommended order:

1. check capability exists
2. check globally enabled
3. check tenant override
4. validate dependency chain
5. return effective enabled/disabled state

RBAC then applies on top of effective capability state.

Route and action guards must evaluate capability state first, then RBAC permissions.

---

## Integration Points

Integrates with:
- capability_system.md
- sidebar_engine.md
- users_rbac module
- page bindings
- shell navigation
- API route guards
- notifications/communication modules (channel gates)

---

## Cache Strategy

Effective capabilities may be cached per institution briefly.

Cache must be invalidated when:
- global capability changes
- tenant override changes
- dependency mapping changes
- role/institution/user permission override changes

---

## Core Capability Restriction

Some capabilities should be marked core and protected from disable-by-accident flows.

Examples:
- AUTH
- USERS_RBAC
- SETTINGS
- SOFTWARE_CAPABILITIES
- PROFILE

Protected capabilities require stronger confirmation or may be non-disableable.

Implementation rule:
- core capabilities must not be disabled by normal UI/API flows
- disabling attempt must return explicit error
- all attempts must be audited (allowed and denied)

---

## Dependency Validation

When enabling a capability:
- validate dependencies are globally enabled
- validate dependencies are tenant-enabled if tenant override flow

When disabling a capability:
- warn on dependent capabilities
- optionally block if active dependencies exist

Default mode for this platform: block disable when active dependents exist.

---

## Audit Requirements

Audit log required for:
- create capability
- edit capability
- enable/disable global capability
- add/edit feature
- add/remove dependency
- tenant override changes
- plan mapping changes
- denied mutation attempts (for traceability)

---

## Codex Auto-Registration Requirement

When a new capability is introduced, implementation is incomplete unless all are created together:

1. capability registry row
2. default feature set
3. capability-permission mappings
4. software default RBAC mappings
5. page/nav capability binding
6. API guard checks
7. audit event definitions

Validation gate:
- run `npm run check:capability-onboarding` in `api/`
- this must fail on missing capability registry/feature-flag/mapping package integrity
