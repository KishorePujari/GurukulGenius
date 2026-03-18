# Tenant Provisioning Architecture

This document defines the platform architecture for creating a new tenant institution in Gurukul Genius.

---

# 1. Purpose

The provisioning architecture ensures that new institutions can be created safely, consistently, and repeatably.

It must support:
- one-click onboarding
- guided onboarding
- seed pack application
- partial failure recovery
- future multi-region scaling

---

# 2. Provisioning Layers

## Layer A: Validation Layer
Checks:
- required onboarding input
- template validity
- uniqueness constraints
- allowed module combinations

## Layer B: Tenant Shell Creation
Creates:
- institution
- basic branding shell
- tenant identifiers
- base scoping records

## Layer C: Seed Layer
Creates:
- campuses
- academic year
- roles
- permissions
- dashboard/navigation defaults
- module defaults

## Layer D: Template Application Layer
Applies:
- institution-type defaults
- report templates
- notification templates
- exam/attendance/fee defaults
- LMS/AI defaults if selected

## Layer E: Readiness Evaluation Layer
Checks what remains before pilot/go-live.

---

# 3. Architecture Principles

- step-based provisioning
- async execution for long-running setup
- strong auditability
- safe retries
- tenant isolation from first creation step
- clean separation of template config and runtime provisioning

---

# 4. Provisioning State Machine

Suggested job states:
- DRAFT
- VALIDATED
- QUEUED
- RUNNING
- PARTIAL_FAILURE
- COMPLETED
- ROLLED_BACK
- CANCELLED

Suggested step states:
- PENDING
- RUNNING
- COMPLETED
- FAILED
- SKIPPED

---

# 5. Future Scalability Considerations

The architecture should later support:
- country/region-specific seed packs
- board-specific provisioning bundles
- franchise chain rollout
- provisioning to different backend clusters/regions if platform scales geographically