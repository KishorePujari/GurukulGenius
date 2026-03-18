# Institution & Campus Module Overview

The Institution & Campus module defines the multi-tenant structure of the Gurukul Genius platform.

This module allows the platform to support multiple institutions and multiple campuses within each institution.

All academic and operational modules must reference this structure.

---

## Hierarchy Structure

Company
→ Institution
→ Campus
→ Course / Program
→ Class / Section

Example:

Invictus Education Group  
→ Gurukul Genius School  
→ Bangalore Campus  
→ CBSE Grade 8  
→ Section A

---

## Responsibilities

This module manages:

- institutions
- campuses
- academic years
- boards (CBSE/ICSE/State etc.)
- courses/programs
- classes/sections
- institution settings

---

## Key Concepts

Institution:
A legal educational entity such as a school or college.

Campus:
A physical location or branch of the institution.

Course / Program:
Academic programs such as CBSE Grade 10, BSc Computer Science, or Java Training.
We will define courses offerred at instituioon level and we will select check boxes for available courses at a campus.

Class / Section:
Student grouping within a course.

---

## System Dependency

All modules must reference:

institution_id  
campus_id