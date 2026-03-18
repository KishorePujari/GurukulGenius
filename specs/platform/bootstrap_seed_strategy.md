# Bootstrap Seed Strategy

This document defines how Gurukul Genius should seed default data during institution onboarding.

---

# 1. Purpose

Bootstrap seeding provides a newly created institution with enough structure to become usable quickly.

Seeding must be:
- template-driven
- safe to retry
- tenant-scoped
- traceable

---

# 2. Seed Categories

## Platform-Referenced Seeds
These are not copied fully into tenant space unless needed.
Examples:
- countries
- states
- qualifications
- boards
- company-owned master catalogs

## Tenant-Created Seeds
Examples:
- campuses
- academic year
- institution settings
- module enables
- report templates
- notification templates
- dashboard defaults

## Optional Domain Seeds
Examples:
- fee defaults
- attendance policy defaults
- grading defaults
- library fine policy defaults
- transport rule defaults
- LMS content scaffolds

---

# 3. Seed Pack Strategy

Seed packs should be reusable bundles.

Examples:
- SCHOOL_CBSE_CORE
- SCHOOL_STATEBOARD_CORE
- COLLEGE_SEMESTER_CORE
- TRAINING_INSTITUTE_AI_CORE
- TRANSPORT_OPTIONAL_PACK
- LIBRARY_OPTIONAL_PACK
- LMS_AI_OPTIONAL_PACK

---

# 4. Seed Logging

Every seed action should log:
- job id
- seed pack
- target entity
- created/updated record reference
- result

---

# 5. Seed Safety Rules

- do not duplicate on retry
- prefer upsert for seedable defaults
- preserve tenant edits after onboarding unless explicitly reapply is requested
- separate mandatory seeds from optional seeds

---

# 6. Recommended Initial Seed Scope

Mandatory:
- institution shell
- at least one campus
- one academic year
- navigation defaults
- role defaults
- dashboard defaults
- super admin account

Common optional:
- attendance defaults
- grading defaults
- fee starter config
- notification templates
- report templates