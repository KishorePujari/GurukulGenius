# Dashboards Module Overview

The Dashboards module provides role-aware landing experiences, executive insights, operational monitoring, KPI cards, graphs, rankings, exceptions, and drilldowns for the Gurukul Genius platform.

Dashboard is the default landing page after login.

The dashboard system must support:

- top-level workspace tabs
- module-specific dashboard tabs
- role-aware dashboard variations
- configurable widgets
- KPI drilldowns
- graph and chart visualization
- exception monitoring
- quick actions
- empty-state guidance
- dashboard personalization

---

# Core Navigation Model

## Global Workspace Tabs
These are not business modules. They represent work modes.

- Dashboard
- Tasks
- Notifications
- Profile
- Guru

## Dashboard Module Tabs
Inside Dashboard, users see role-specific module tabs.

Examples:

For Chairman / Founder:
- Overview
- Attendance
- Academics
- Finance
- Workforce
- Operations
- Transport
- Communication
- AI Insights

For Teacher:
- Today
- Attendance
- Homework
- Classes
- Students
- Messages

For Parent:
- Overview
- Attendance
- Fees
- Homework
- Timetable
- Transport
- Messages
- Progress

---

# Design Goal

Dashboard must feel like a command center.

It should provide:

- fast understanding
- actionable insight
- role-appropriate information
- minimal clutter
- clean graphs and trends
- clear drilldowns

---

# Core Principles

- Dashboard is insight-first
- Tasks is action-first
- Notifications is communication-first
- Profile is identity/settings-first
- Guru is AI-assistant-first

These must remain conceptually separate.

---

# Supported Dashboard Types

- Company dashboard
- Chairman / Founder dashboard
- Super Admin dashboard
- Campus Admin dashboard
- Principal dashboard
- Teacher dashboard
- Parent dashboard
- Student dashboard
- Finance dashboard
- Transport dashboard
- HR dashboard

---

# Widget System

Dashboards must be widget-driven.

Each dashboard screen should be built from configurable widgets such as:

- KPI cards
- trend charts
- heatmaps
- rankings
- map widgets
- pending approval queues
- exception lists
- timeline widgets
- quick action cards

Widgets should be configurable by:

- role
- institution
- module
- scope
- date range