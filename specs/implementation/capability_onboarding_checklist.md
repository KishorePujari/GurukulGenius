# Capability Onboarding Checklist

Use this checklist for every new capability or major sub-capability.

## A) Registry
- [ ] capability code finalized
- [ ] capability name + description finalized
- [ ] module/category assigned
- [ ] core/non-core decided
- [ ] registry row added (`product_capabilities`)

## B) Feature Set
- [ ] `.view` added
- [ ] `.create` added (if needed)
- [ ] `.update` added (if needed)
- [ ] `.delete` added (if needed)
- [ ] `.manage` added (if needed)
- [ ] domain-specific features added

## C) Mapping + RBAC
- [ ] capability-permission mapping added (`capability_permission_map`)
- [ ] default role permissions seeded (`rbac_role_permissions`)
- [ ] institution role override compatibility verified
- [ ] user override compatibility verified

## D) Flagging
- [ ] software-level default flag seeded (`feature_flags`, PRODUCT)
- [ ] institution override support confirmed
- [ ] dependency links created where required

## E) UI
- [ ] page binding added in `specs/page_bindings/*`
- [ ] sidebar/nav registry updated
- [ ] menu visibility respects capability + `.view`
- [ ] actions respect granular feature permissions

## F) API
- [ ] route/service guarded by capability check
- [ ] route/service guarded by permission check
- [ ] correct denial codes used

## G) Audit + Observability
- [ ] mutation events audited
- [ ] denied attempts audited where applicable
- [ ] health/diagnostic visibility updated if needed

## H) Documentation
- [ ] module technical spec updated
- [ ] API contract updated
- [ ] acceptance criteria updated
- [ ] current stage reference updated

## I) Test Coverage
- [ ] software OFF blocks all tenants
- [ ] institution OFF blocks scoped tenant only
- [ ] role default works
- [ ] institution RBAC override works
- [ ] user allow/revoke override works
- [ ] UI hide + API deny both verified

## Exit Rule
Do not mark capability implementation complete until all sections A-I are checked.
