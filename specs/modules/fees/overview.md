# Fees Module Overview

The Fees module manages student billing, invoicing, collection, adjustments, reminders, and reconciliation for the Gurukul Genius platform.

This module supports:

- schools
- colleges
- universities
- training institutes

The module is responsible for:

- fee plan definition
- fee component mapping
- billing schedule generation
- invoice creation
- family billing
- collection and receipts
- discounts and concessions
- late fee rules
- due tracking
- reminders and escalations
- online payment initiation
- reconciliation
- fee reports and exports
- some adhoc fee collection like class picture fee, school annual day fee, that has to go to a specific teacher or person or account

This module integrates with:

- students
- institution management
- master data
- reporting framework
- notification architecture
- accounting / finance
- parent portal

---

# Core Concepts

## Fee Plan
A reusable pricing structure assigned to students or groups.

## Fee Component
A billable line item such as tuition, transport, hostel, exam fee, etc.

## Invoice
A generated payable record for a student/family and billing cycle.

## Collection
A payment received manually or digitally.

## Family Billing
A model where one guardian pays dues for multiple wards.

## Due Engine
The logic that determines outstanding payable amounts and overdue status.

---

# Key Rules

- all fee records are institution-scoped
- billing must be traceable to student and academic context
- manual and online payments must both be supported
- discounts/concessions must be auditable
- reminders must be policy-driven
- reconciliation must not mutate raw transaction history destructively