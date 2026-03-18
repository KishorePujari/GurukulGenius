# Navigation Overview

This document defines the global navigation architecture for Gurukul Genius.

The goal is to provide:

- role-aware navigation
- minimal clutter
- predictable grouping
- fast access to high-frequency actions
- clean separation between operational actions and configuration/settings

Navigation must be consistent across web, tablet, and mobile layouts.

---

# Navigation Principles

## 1. Show users what they need most
High-frequency actions should appear at root level.

Examples:
- teachers: Take Attendance
- fee collector: Fee Collection
- parents: Attendance, Fees, Homework
- security: Visitor Check-in

## 2. Put configuration under grouped settings
Low-frequency configuration should not clutter root navigation.

Examples:
- attendance modes
- fee policies
- grading rules
- institution settings
- master data

## 3. Separate software-level configuration from institution-level configuration
Company roles manage global/software-wide setup.
Institution roles manage institution-specific setup.

## 4. Root navigation should be role-first, not module-first
The best navigation is based on the user's work, not on internal system design.

## 5. Settings should be grouped and searchable
Large configuration trees should be grouped under:
- Software Capabilities
- Settings
- Security & Compliance
- Reports
- Integrations

---

# Global Navigation Layers

## Layer 1: Workspace Tabs
Top-level workspaces:
- Dashboard
- Tasks
- Notifications
- Profile
- Guru

## Layer 2: Sidebar Navigation
Role-specific side menu.

## Layer 3: In-page tabs / sub-navigation
Used inside modules and detail pages.

---

# Root vs Settings Rule

## Root Navigation
Put high-frequency operational actions here.

Examples:
- Take Attendance
- Attendance Review
- Fee Collection
- Visitor Check-in
- Pickup Requests
- Marks Entry

## Settings Navigation
Put lower-frequency setup/configuration here.

Examples:
- attendance modes
- fee setup
- exam setup
- report templates
- institution branding
- roles and permissions