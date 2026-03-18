# Exams Module Overview

The Exams module manages examination planning, assessment structures, marks entry, grading, report generation, and performance analytics for the Gurukul Genius platform.

This module is responsible for:

- exam definitions
- exam schedules
- subject and component mapping
- mark entry
- grading rules
- internal / external assessment handling
- practical / theory split
- hall ticket readiness where applicable
- result publication
- report cards / marksheets
- student performance analytics
- exam-linked parent communication
- diagnostic and AI-learning signals

This module supports:

- schools
- colleges
- universities
- training institutes

It integrates with:

- institution management
- academics
- students
- LMS and AI learning
- dashboards
- reporting framework
- communication module

---

# Core Concepts

## Exam
A formal assessment event or grouped examination cycle.

## Exam Component
A sub-part of evaluation such as:
- theory
- practical
- internal assessment
- viva
- project
- assignment-linked marks

## Marks Entry
The workflow for entering or importing student marks.

## Grading Policy
The rule used to convert raw marks into grades, grade points, percentages, or result status.

## Result Publication
The controlled release of evaluated results to students/parents.

## Report Card / Marksheet
A configurable formal output showing student performance.

---

# Supported Exam Patterns

The module should support:

- periodic exams
- unit tests
- midterm / term exams
- final exams
- internal assessments
- practical exams
- semester exams
- trimester exams
- batch-end evaluation
- grade-only evaluation
- marks + grade evaluation

---

# Key Rules

- exam configuration must align to academic structure
- marks must be mapped to valid subject / component / student scope
- grading must be configurable by institution
- once results are published, destructive mutation should be restricted
- corrections should be tracked through controlled review workflows
- report cards must be template-driven and institution configurable