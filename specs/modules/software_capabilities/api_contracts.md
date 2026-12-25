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

### MVP-01: frozen pilot feature plan

`POST /v1/licenses/save` accepts optional `featurePlan: "PILOT_MVP_V1" | null`.
Omission preserves the saved value; explicit null restores normal feature
resolution. `POST /v1/licenses/list` returns it independently of `plan`.
Company license management, contract version checks and subscription audit
apply. The mapping editor cannot change this reserved plan. See
[MVP readiness](../../../MVP_READINESS.md) for deployment and rollback.
