# Page Bindings — Overview

This folder contains page-level capability bindings for all modules in Gurukul Genius.

These files define how each page connects to:

- capability system
- RBAC (features)
- sidebar navigation
- mobile navigation
- UI actions
- route guards
- demo behavior
- Guru/help system

---

# Why This Exists

UI alone is not enough.

Without bindings:
- menus may show incorrectly
- users may access unauthorized actions
- APIs and UI may go out of sync
- demo mode may break
- Codex may generate inconsistent implementations

Page bindings ensure:
- consistency
- security
- scalability
- maintainability

---

# How It Works

Each module has its own file:

examples:
- attendance.md
- students.md
- users.md
- fees.md

Each file defines all pages of that module.

---

# Mandatory Sections Per Page

Each page must define:

- page_name
- route
- capability
- view_feature
- actions (feature mapping)
- navigation placement
- mobile behavior
- role access
- demo rules
- Guru prompts

---

# Naming Rules

- one file per module
- use module name in lowercase
- use `.md` extension

---

# Codex Rules

Codex must:

- read page bindings before creating UI
- not create pages without binding
- map all UI actions to features
- respect navigation mapping
- enforce route guards

Codex must NOT:

- assume permissions
- hardcode menu logic
- expose unauthorized actions

---

# Folder Structure

specs/page_bindings/
  README.md
  attendance.md
  students.md
  staff.md
  users.md
  fees.md
  ...

---

# Non-Negotiable

- every page must be defined here
- every action must map to a feature
- every route must be guarded
- every page must define demo behavior