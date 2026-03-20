# Software Capabilities Roles & Permissions

## Primary Roles

### COMPANY_CEO
Can:
- create capabilities
- edit capabilities
- enable/disable globally
- manage tenant overrides
- manage dependencies
- view/export audit
- manage plan mapping

### COMPANY_ASSOCIATE
Can:
- view capabilities
- manage selected capabilities
- manage tenant overrides if allowed
- view/export audit if allowed

### SUPER_ADMIN
Can:
- view enabled capabilities as effective outcome
- cannot manage global capability registry
- cannot manage institution override control-plane

### CAMPUS_ADMIN
May:
- view enabled institution features only
- cannot manage control-plane overrides

### Other Roles
Usually:
- no access to capability administration

## Control-plane ownership rule
- Capability registry and institution override screens are available only under `Platform Settings`.
- Only `COMPANY_CEO` and `COMPANY_ASSOCIATE` can access these screens and APIs.

---

# Suggested Features

- software_capabilities.view
- software_capabilities.manage
- software_capabilities.tenant_override
- software_capabilities.audit
- software_capabilities.export
- software_capabilities.plan_manage
