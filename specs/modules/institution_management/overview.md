# Institution Management Module Overview

The Institution Management module defines the tenant structure and academic setup of the Gurukul Genius platform.

This module is responsible for configuring:

- institutions
- campuses
- academic years
- programs / courses
- classes / sections
- institution-level defaults
- branding and policy configuration

This module is a prerequisite for:

- students
- staff
- attendance
- timetable
- exams
- fees
- transport
- communication
- reporting

---

# Scope

This module supports the following institution types:

- school
- college
- university
- training institute

---

# Core Concepts

## Institution
A legal educational entity such as a school, college, university, or training institute.

## Campus
A branch or physical operating location under an institution.

## Academic Year
A time-bound academic session under an institution.

## Program / Course
An academic offering such as:
- Grade 8 CBSE
- BSc Computer Science
- Java Full Stack Training

## Class / Section / Batch
A delivery group under a program or course.

---

# Key Rules

- all institution-owned data must carry institution_id
- campus must always belong to an institution
- academic years are institution scoped
- classes and sections are campus scoped where applicable
- institution profile controls branding, enabled boards, and defaults