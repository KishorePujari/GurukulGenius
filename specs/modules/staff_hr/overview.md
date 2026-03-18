# Staff HR Module Overview

The Staff HR module manages the full staff lifecycle for the Gurukul Genius platform.

This module is responsible for:

- vacancy and recruitment workflows
- interview and selection workflows
- staff master profile
- employment and campus assignment
- qualifications and documents
- staff attendance and leave linkage
- payroll configuration
- institution-level payroll setup
- individual payroll overrides
- salary processing
- salary advances and loans
- tax configuration and tax regime selection
- proof submission and verification
- appraisals and increment workflows
- resignation, transfer, and termination
- payslip and HR reporting

This module supports:

- schools
- colleges
- universities
- training institutes

It integrates with:

- institution management
- master data
- attendance
- academics
- fees/accounting
- communication
- reporting framework
- security model

---

# Core Concepts

## Staff Profile
The base identity and employment profile of a staff member.

## Employment Profile
Institution/campus/designation/category-specific employment data.

## Payroll Policy
Institution-level configuration for salary structure and processing.

## Payroll Override
Per-person override to institution payroll defaults.

## Tax Profile
The staff member’s tax setup including regime selection and declarations.

## Appraisal Cycle
A structured performance review period tied to rating, feedback, and revision decisions.

---

# Key Rules

- all staff data is institution scoped
- campus assignment must align to valid institution campus
- sensitive data must be stored separately and access protected
- payroll defaults may be set at institution level and overridden per employee
- payroll transactions must be auditable and history-preserving
- tax regime selection and proof verification must be tracked per financial year
- appraisal history must be retained