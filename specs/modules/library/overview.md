# Library Module Overview

The Library module manages physical books, digital resources, issue/return workflows, reservations, fines, and reading intelligence for the Gurukul Genius platform.

This module is responsible for:

- catalog management
- physical book copy management
- issue / return / renewal
- reservation management
- overdue and fine tracking
- digital library access
- reading progress tracking
- vocabulary linkage from reading materials
- reading recommendations
- library analytics and reports

This module supports:

- schools
- colleges
- universities
- training institutes

It integrates with:

- students
- staff HR
- LMS and AI learning
- student profile 360
- dashboards
- communication
- reporting framework

---

# Core Concepts

## Catalog Item
A book or learning resource such as:
- physical book
- ebook
- journal
- magazine
- article
- study material

## Book Copy
A unique issuable physical copy of a catalog item.

## Circulation
The process of issue, return, renewal, reservation, and overdue handling.

## Digital Resource
A non-physical resource that can be accessed online.

## Reading Intelligence
Tracking reading behavior, engagement, progress, and vocabulary signals from reading material.

---

# Module Layers

## Traditional Library Layer
- catalog
- copies
- issue/return
- reservation
- fines
- reports

## Reading Intelligence Layer
- reading progress
- reading recommendations
- vocabulary extraction linkage
- engagement analytics

---

# Key Rules

- all library records must be institution scoped
- campus/library location must align with institution where applicable
- copy-level issue history must remain auditable
- overdue/fine rules must be configurable
- parent/student views must remain role-scoped
- reading intelligence must integrate safely with LMS and AI systems