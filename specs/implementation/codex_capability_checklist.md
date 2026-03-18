# Codex Capability Implementation Checklist

This document defines the **mandatory checklist Codex must follow** whenever implementing any new module, feature, or capability in Gurukul Genius.

This is the execution layer built on top of:

- specs/platform/capability_system.md
- specs/platform/capability_registry_template.md
- specs/platform/sidebar_engine.md
- specs/navigation/*
- specs/modules/*

---

# 1. Purpose

This checklist ensures:

- no feature is partially implemented
- UI, API, permissions, and navigation stay aligned
- multi-tenant + RBAC rules are never violated
- demo mode, audit, and help are always covered
- scalability and maintainability are preserved

Codex must treat this checklist as **non-optional**.

---

# 2. When to Use This Checklist

This checklist must be executed when:

- creating a new module (e.g., Store, Visitor, LMS)
- adding a new feature inside a module
- adding a new screen/page
- introducing a new workflow
- adding new actions (approve, distribute, etc.)
- adding new settings
- adding new reports
- adding new AI engines

---

# 3. Phase 1 — Capability Registration

## 3.1 Create Capability Entry

- [ ] Define `capability_code`
- [ ] Define `capability_name`
- [ ] Define description
- [ ] Define module_code
- [ ] Define category
- [ ] Define owner_scope (SOFTWARE / TENANT / BOTH)
- [ ] Define default status (ENABLED / OPTIONAL / DISABLED)

## 3.2 Define Scope

- [ ] Software-level control required?
- [ ] Tenant-level override allowed?
- [ ] Campus-level variation needed?
- [ ] User override supported?

## 3.3 Register in Capability Registry

- [ ] Add full entry using `capability_registry_template.md`

---

# 4. Phase 2 — Feature Definition

## 4.1 Generate Default Features

- [ ] `<capability>.view`
- [ ] `<capability>.create`
- [ ] `<capability>.update`
- [ ] `<capability>.delete`
- [ ] `<capability>.manage`

## 4.2 Add Additional Features if Needed

- [ ] `.settings`
- [ ] `.approve`
- [ ] `.report`
- [ ] `.export`
- [ ] `.assign`
- [ ] `.review`
- [ ] custom features (domain-specific)

## 4.3 Map Features to Roles

- [ ] Define role defaults
- [ ] Ensure no unintended over-permission
- [ ] Validate least-privilege model

---

# 5. Phase 3 — Data Model

## 5.1 Tables

- [ ] Create normalized tables
- [ ] Avoid wide tables
- [ ] Use foreign keys properly
- [ ] Use plural naming

## 5.2 Required Columns

- [ ] id
- [ ] institution_id
- [ ] campus_id (if applicable)
- [ ] created_at
- [ ] updated_at
- [ ] created_by
- [ ] updated_by
- [ ] status

## 5.3 Sensitive Data Handling

- [ ] Encrypt if required
- [ ] Mask in UI
- [ ] Audit reads if sensitive

## 5.4 Audit Tables

- [ ] Add history tables if needed
- [ ] Ensure traceability of changes

---

# 6. Phase 4 — API Layer

## 6.1 Routes

- [ ] Create `/v1/<module>` routes
- [ ] Follow REST conventions

## 6.2 Validation

- [ ] Validate inputs at route layer
- [ ] Reject invalid payloads

## 6.3 Tenant Enforcement

- [ ] Enforce institution_id
- [ ] Validate campus belongs to institution

## 6.4 RBAC Enforcement

- [ ] Check required feature
- [ ] Block unauthorized access

## 6.5 Pagination

- [ ] Add pagination for list APIs

## 6.6 Error Handling

- [ ] Standard error format
- [ ] Proper HTTP codes

---

# 7. Phase 5 — Navigation Integration

## 7.1 Sidebar Mapping

- [ ] Add to correct group (Software Capabilities / Settings / Root)
- [ ] Define label, icon, route
- [ ] Define parent-child if needed

## 7.2 Capability Gating

- [ ] Hide menu if capability disabled
- [ ] Hide menu if `.view` missing

## 7.3 Role Experience

- [ ] Verify correct placement for each role
- [ ] Avoid clutter

---

# 8. Phase 6 — Mobile Navigation

## 8.1 Bottom Navigation

- [ ] Decide if eligible for bottom nav
- [ ] Ensure high-frequency only

## 8.2 More Drawer

- [ ] Add to appropriate group
- [ ] Ensure consistency with desktop

## 8.3 Responsiveness

- [ ] Verify layout for mobile/tablet

---

# 9. Phase 7 — UI Screens

## 9.1 Screens Required

- [ ] List screen
- [ ] Detail screen
- [ ] Create/Edit screen
- [ ] Settings screen (if applicable)
- [ ] Dashboard view (if applicable)

## 9.2 UI Patterns

- [ ] Table + Card view support
- [ ] Filters/search/sort
- [ ] Pagination
- [ ] Bulk actions

## 9.3 Role Variants

- [ ] Teacher view
- [ ] Admin view
- [ ] Parent view
- [ ] Limited user view

---

# 10. Phase 8 — Page Action Control

## 10.1 Map Actions to Features

- [ ] Add button → `.create`
- [ ] Edit → `.update`
- [ ] Delete → `.delete`
- [ ] Approve → `.approve`

## 10.2 UI Behavior

- [ ] Hide OR disable unauthorized actions
- [ ] Show tooltip if disabled

---

# 11. Phase 9 — Workflow Integration

## 11.1 Define Workflows

- [ ] Create flow
- [ ] Approval flow (if applicable)
- [ ] Notification triggers
- [ ] Status transitions

## 11.2 Edge Cases

- [ ] Retry scenarios
- [ ] Partial completion
- [ ] Failure handling

---

# 12. Phase 10 — Notifications Integration

## 12.1 Events

- [ ] Define trigger events
- [ ] Map to templates

## 12.2 Channels

- [ ] Push
- [ ] SMS
- [ ] Email
- [ ] WhatsApp

## 12.3 Queue

- [ ] Add to notification queue
- [ ] Retry logic

---

# 13. Phase 11 — Reporting

## 13.1 Reports

- [ ] Summary reports
- [ ] Detail reports
- [ ] Role-specific reports

## 13.2 Export

- [ ] CSV
- [ ] PDF (configurable templates)

## 13.3 Configurable Reports

- [ ] Use template engine
- [ ] Allow tenant customization

---

# 14. Phase 12 — Demo Mode

## 14.1 Visibility

- [ ] Should it appear in demo?

## 14.2 Interaction

- [ ] Allow navigation
- [ ] Allow simulation

## 14.3 Write Protection

- [ ] Block save operations
- [ ] Show demo warning

---

# 15. Phase 13 — Help & Guru Integration

## 15.1 Help Content

- [ ] Screen-level help text
- [ ] Tooltips

## 15.2 Guru Prompts

- [ ] Define common queries
- [ ] Link to module actions

---

# 16. Phase 14 — Security

## 16.1 Data Protection

- [ ] Encrypt sensitive data
- [ ] Mask UI

## 16.2 API Security

- [ ] Auth required
- [ ] Rate limiting if needed

## 16.3 Audit

- [ ] Log sensitive actions
- [ ] Log config changes

---

# 17. Phase 15 — Performance & Scale

## 17.1 Query Optimization

- [ ] Index important fields
- [ ] Avoid N+1 queries

## 17.2 Async Processing

- [ ] Use jobs for heavy tasks

## 17.3 Large Data Handling

- [ ] Pagination mandatory
- [ ] Lazy loading

---

# 18. Phase 16 — Offline Support

## 18.1 WebView Compatibility

- [ ] Ensure works in mobile shells
- [ ] Cache critical data

## 18.2 Sync Strategy

- [ ] Queue offline actions
- [ ] Sync on reconnect

---

# 19. Phase 17 — Testing (UAT Alignment)

## 19.1 Test Cases

- [ ] Role-based access validation
- [ ] UI visibility validation
- [ ] API authorization validation

## 19.2 Edge Cases

- [ ] Invalid inputs
- [ ] Unauthorized access
- [ ] Multi-tenant isolation

## 19.3 Performance

- [ ] Load testing where needed

---

# 20. Phase 18 — Deployment Readiness

## 20.1 Feature Flags

- [ ] Capability toggle tested

## 20.2 Migration

- [ ] DB migration scripts ready

## 20.3 Backward Compatibility

- [ ] No breaking existing flows

---

# 21. Final Gate (Mandatory)

Codex must confirm:

- [ ] Capability registered
- [ ] Features defined
- [ ] APIs secured
- [ ] UI connected to permissions
- [ ] Navigation integrated
- [ ] Demo rules defined
- [ ] Notifications connected
- [ ] Reports available
- [ ] Audit enabled
- [ ] Mobile supported

If any item is missing → implementation is incomplete.

---

# 22. Non-Negotiable Rules

- No module without capability
- No UI without permission control
- No API without tenant enforcement
- No action without feature mapping
- No menu without capability gating
- No demo without write protection
- No sensitive action without audit

---

# 23. Codex Behavior Rule

Codex must:

- follow this checklist sequentially
- not skip phases
- not assume defaults silently
- explicitly define missing items
- generate all required files

Codex must NOT:

- partially implement modules
- expose unauthorized UI
- bypass capability system
- hardcode role behavior outside RBAC