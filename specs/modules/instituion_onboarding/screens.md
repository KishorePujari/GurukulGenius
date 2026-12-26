# Institution Onboarding Screens

## Current entry point: institution_management.html

Company users with setup access use Add Institution > Quick / guided setup & drafts.
Readiness is part of the selected institution, not a separate menu. Legacy
onboarding.html and readiness.html links redirect to Institution Management.

## Original dashboard proposal

Purpose:
Entry point for onboarding operations.

Widgets:
- onboarding templates count
- recent onboarding jobs
- failed provisioning jobs
- institutions created this month
- time to readiness average

Actions:
- create new institution
- clone template
- retry failed onboarding
- view onboarding history

---

## Screen 2: onboarding_template_selector.html

Purpose:
Allow user to choose onboarding archetype.

Template cards may include:
- CBSE School
- State Board School
- College
- Training Institute
- University
- Blank Setup
- Clone Existing

Each card shows:
- institution type
- modules included
- default settings summary
- recommended for whom

Actions:
- choose template
- preview template
- compare templates

---

## Screen 3: onboarding_wizard.html

Purpose:
Collect required onboarding inputs.

Suggested steps:

### Step 1: Institution Basics
- institution name
- institution type
- legal name optional
- country
- state
- default language
- timezone

### Step 2: Academic Model
- board
- academic year start month
- classes/program model
- attendance default
- grading model

### Step 3: Module Selection
- students
- attendance
- exams
- fees
- communication
- transport
- library
- LMS
- AI
- visitor/security
- HR/payroll

### Step 4: Campus Setup
- number of campuses
- default campus name
- optional multiple campus names

### Step 5: Branding
- logo optional
- primary color
- secondary color
- short name
- custom domain optional

### Step 6: Admin Users
- super admin name
- email
- mobile
- optional campus admin/principal

### Step 7: Review & Create
- template summary
- modules selected
- defaults selected
- estimated provisioning actions

Actions:
- save draft
- create institution
- go back
- edit step

---

## Screen 4: onboarding_progress.html

Purpose:
Show provisioning progress after create is triggered.

Displays:
- overall progress %
- current step
- completed steps
- failed steps
- warnings
- retry available if partial failure

Example steps:
- create institution
- create campus
- seed modules
- create roles
- create users
- apply templates
- finalize checklist

---

## Screen 5: onboarding_result.html

Purpose:
Show completion summary.

Sections:
- institution created summary
- admin accounts created
- modules enabled
- remaining actions
- warnings
- readiness score

Actions:
- open institution dashboard
- open settings
- download onboarding summary
- retry failed step
- create another institution

---

## Screen 6: onboarding_history.html

Purpose:
List past onboarding jobs.

Columns:
- job id
- institution name
- template used
- created by
- started at
- completed at
- status
- readiness status

Actions:
- view details
- retry failed steps
- download summary
- clone as new template

---

## Screen 7: onboarding_template_manager.html

Purpose:
Manage onboarding templates.

Functions:
- create template
- edit template
- activate/deactivate template
- clone template
- assign default module bundle
- define default seed pack

Used by:
- company roles

---

## Screen 8: onboarding_job_detail.html

Purpose:
Inspect a specific onboarding job deeply.

Sections:
- input snapshot
- steps executed
- logs
- created records summary
- rollback status
- retry history
