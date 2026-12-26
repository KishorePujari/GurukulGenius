# Institution Onboarding Module Overview

## MVP-09: explicit choices (supersedes starter defaults)

Institution type supplies suggestions only. Both company-only creation paths
start with no boards, classes, sections, subjects, attendance or dates selected.
POST jobs/create and drafts use template for the institution type and boardIds
and classes on the primary site and each campuses entry. Each class contains
name and optional sections [{code, name, displayName, capacity}]. Dates are
required for classes. Use academics.manage for academic selections.

Migration 207 stores the type, campus board mappings and optional section code
and title. section_name is the display label, falling back to name then code.
Capacity is the admissions limit, not a second copy of the seat count.
With no campus board configuration, existing institution board rules apply.
No section rows are generated for a class without sections.

The Institution Onboarding module provides fast, repeatable, and controlled provisioning of a new client/institute in Gurukul Genius.

Its goal is to enable:

- one-click onboarding for common institution types
- guided onboarding for custom institutions
- reusable onboarding templates
- automated tenant provisioning
- reduced manual setup effort
- predictable go-live readiness

This module is platform-level and primarily used by company roles.

---

# Vision

A new institution should be created from a single onboarding workflow that:

- creates tenant records
- seeds selected modules
- applies defaults and templates
- creates admin users
- configures initial branding
- sets initial policies
- returns a readiness checklist

The onboarding experience should feel like:

template selection → minimal setup inputs → create institution → track provisioning → review readiness

---

# Supported Institution Archetypes

The system should support onboarding templates for:

- CBSE School
- State Board School
- ICSE/ISC School
- PU / Junior College
- College / Degree Institution
- University / Multi-campus Institution
- Training Institute
- Preschool / Nursery-focused Institution

Institutions may also use a:
- Custom Template
- Clone Existing Institution Template
- Minimal Blank Setup

---

# Primary Responsibilities

The module is responsible for:

- onboarding template selection
- tenant creation
- campus creation
- software capability selection
- institution settings bootstrap
- module enablement
- branding defaults
- master/catalog mapping bootstrap
- admin account creation
- readiness checklist generation
- onboarding status tracking
- retry/rollback of provisioning steps

---

# What One-Click Onboarding Must Create

Depending on template and selected options, onboarding should create:

- institution
- default campus (or multiple campuses if selected)
- academic year
- base programs/courses structure
- selected subjects
- selected module enablement
- attendance defaults
- fee defaults
- grading defaults
- exam defaults
- report templates
- notification templates
- dashboard defaults
- sidebar/navigation defaults
- roles and base permissions
- super admin account
- optional principal/campus admin accounts

---

# Onboarding Modes

## 1. Template-Based One-Click
Fastest mode.
Best for standard institution archetypes.

## 2. Guided Setup
Wizard-driven setup with more input fields.

## 3. Clone-Based
Create a new institution using another institution or saved blueprint as a base.

## 4. Minimal Provision
Creates only the tenant shell and minimal required records.

---

# Inputs Required for One-Click Onboarding

Minimum recommended inputs:

- institution name
- institution type
- board or academic model
- state / country
- number of campuses
- preferred onboarding template
- selected modules
- primary admin name
- primary admin mobile/email
- default language
- theme basics

Optional:
- custom domain
- logo
- session start month
- fee billing model
- attendance mode default
- transport enabled
- hostel enabled
- library enabled
- LMS enabled
- AI enabled

---

# Outputs of Onboarding

After onboarding completes, the system should provide:

- institution ID
- admin account(s)
- provision status
- seeded module summary
- setup readiness checklist
- warnings / missing items
- direct links to key settings pages
- go-live recommendation status

---

# Key Rules

- onboarding must be idempotent at step level where practical
- onboarding must be auditable
- onboarding must be template-driven
- onboarding failures must be visible and recoverable
- provisioning must respect tenant isolation
- company roles control software-level defaults
- institution-level settings must remain editable post-onboarding

---

# Dependencies

This module depends on:

- institution management
- master data governance
- navigation rules
- dashboard defaults
- reporting framework
- notification architecture
- RBAC rules
- tenant provisioning architecture
