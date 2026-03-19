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
- view tenant-available capabilities
- manage institution-level overrides only if platform policy allows
- cannot manage global capability registry by default

### CAMPUS_ADMIN
May:
- view enabled institution features
- enable/disable institution-allowed optional features if policy allows

### Other Roles
Usually:
- no access to capability administration

---

# Suggested Features

- software_capabilities.view
- software_capabilities.manage
- software_capabilities.tenant_override
- software_capabilities.audit
- software_capabilities.export
- software_capabilities.plan_manage