# Software Capabilities API Contracts

Base:
`/v1/software-capabilities`

Compatibility note:
- Existing `/v1/security/capabilities*` endpoints may remain as temporary aliases.
- New work must target this module base contract.

## Capability Registry
- GET /capabilities
- POST /capabilities
- GET /capabilities/{id}
- PUT /capabilities/{id}
- PATCH /capabilities/{id}/status

---

## Feature Matrix
- GET /capabilities/{id}/features
- POST /capabilities/{id}/features
- PUT /features/{id}
- PATCH /features/{id}/status
- POST /capabilities/{id}/generate-default-features

---

## Dependencies
- GET /dependencies
- POST /dependencies
- PUT /dependencies/{id}
- DELETE /dependencies/{id}
- GET /capabilities/{id}/dependency-health

---

## Tenant Overrides
- GET /tenant-overrides
- GET /institutions/{institutionId}/capabilities
- PUT /institutions/{institutionId}/capabilities/{capabilityCode}
- POST /institutions/{institutionId}/capabilities/bulk-update

---

## Effective Capability Resolution
- GET /institutions/{institutionId}/effective-capabilities
- GET /me/effective-capabilities
- GET /effective/{capabilityCode}?institutionId={id}

---

## Audit
- GET /audit
- GET /audit/{id}
- GET /audit/export

---

## Plan Mapping (Future)
- GET /plans
- GET /plans/{planCode}/capabilities
- PUT /plans/{planCode}/capabilities

---

## Guard Behavior (Required)

For every protected feature API in other modules:

1. verify effective capability enabled (software + institution)
2. verify RBAC permission (role + institution override + user override)
3. return structured denial:
   - `CAPABILITY_DISABLED` when capability is off
   - `RBAC_DENIED` when capability is on but permission denied

### School defaults (migration 201)

New institutions created via either setup endpoint automatically use the
core capability defaults. No license is required. Subscription requests no
longer accept featurePlan. Existing explicit restrictions remain in force.
School capability overrides may enable eligible add-ons subject to product,
campus and user checks. See [MVP readiness](../../../MVP_READINESS.md).
