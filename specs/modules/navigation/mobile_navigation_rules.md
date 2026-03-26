# Mobile Navigation Rules

This document defines how navigation should work on mobile devices for Gurukul Genius.

Mobile navigation must not simply copy the desktop sidebar.

The goal is to provide:

- faster access to high-frequency actions
- reduced clutter
- touch-friendly navigation
- role-aware simplification
- strong discoverability for core actions

This file should be used together with:
- specs/navigation/overview.md
- specs/navigation/grouping_rules.md
- specs/navigation/role_sidebars.md
- specs/navigation/function_to_navigation_map.md

---

# 1. Mobile Navigation Principles

## 1.1 Prioritize top tasks
On mobile, show what users do most often.

Examples:
- teacher: Take Attendance
- parent: Attendance, Fees, Messages
- security: Check-in, Pickup Requests
- librarian: Issue / Return

## 1.2 Reduce hierarchy depth
Avoid deep nested menu trees on mobile.

Prefer:
- bottom navigation for primary workspaces
- quick actions
- simplified “More” drawer

## 1.3 Use role-aware simplification
Users should see fewer items on mobile than on desktop when appropriate.

## 1.4 Keep Dashboard, Tasks, Notifications, and Guru easy to reach
These should remain top-level experiences.

## 1.5 Separate browse vs act
Users often want either:
- quick action
- quick summary

Support both clearly.

## 1.6 Single Institution Auto-Select Rule
For any screen with an institution filter/selector:
- if accessible institution count = 1:
  - auto-select institution in state
  - hide institution selector from UI
  - still pass institution_id in API calls
- if accessible institution count > 1:
  - show institution selector
  - require explicit selection before data load where applicable

This rule applies to desktop/tablet/mobile consistently.

---

# 2. Recommended Mobile Navigation Model

Use three navigation elements together.

## 2.1 Top App Bar
Contains:
- page title or active tab
- global search or Guru entry
- notification bell
- profile/avatar

## 2.2 Bottom Navigation
Use for the most important top-level workspaces.

Recommended items:
- Dashboard
- Tasks
- Notifications
- Guru
- More

Do not overload bottom navigation beyond 5 items.

## 2.3 More Drawer / Sheet
Contains role-specific module shortcuts and settings.

This is where lower-frequency navigation lives.

---

# 3. Bottom Navigation Standard

Recommended default bottom tabs:

- Dashboard
- Tasks
- Notifications
- Guru
- More

Alternative parent/student variant:
- Dashboard
- Attendance / Progress
- Notifications
- Guru
- More

Alternative operational role variant:
- Dashboard
- Action
- Notifications
- Guru
- More

Use only when the role clearly benefits from one direct operational tab.

---

# 4. Mobile Dashboard Behavior

Dashboard remains the default landing page.

Inside Dashboard:

- use horizontal tab scroller for inner dashboard tabs
- use stacked KPI cards
- show one major chart block at a time
- collapse dense tables into cards or compact rows
- prioritize high-severity alerts and exceptions first

Examples:
- Attendance tab on mobile should show:
  - compliance %
  - missing attendance count
  - top 5 risky items
  - one trend chart
- Finance tab on mobile should show:
  - outstanding amount
  - due today
  - overdue count
  - fee risk card

---

# 5. Mobile Role Rules

## 5.1 Company Roles
Bottom nav:
- Dashboard
- Tasks
- Notifications
- Guru
- More

More drawer:
- Institutions
- Software Capabilities
- Reports
- Administration

Do not attempt to expose every master item in bottom navigation.

## 5.2 Chairman / Founder
Bottom nav:
- Dashboard
- Tasks
- Notifications
- Guru
- More

More drawer:
- Students
- Staff
- Finance
- Transport
- Reports
- Settings

## 5.3 Super Admin / Campus Admin
Bottom nav:
- Dashboard
- Tasks
- Notifications
- Guru
- More

More drawer:
- Students
- Staff
- Attendance
- Exams
- Fees
- Transport
- Visitor & Security
- Settings
- Reports

## 5.4 Principal
Bottom nav:
- Dashboard
- Tasks
- Notifications
- Guru
- More

More drawer:
- Attendance
- Academics
- Exams
- Students
- Teachers
- Communication
- Settings
- Reports

## 5.5 Teacher
Bottom nav:
- Dashboard
- Take Attendance
- Notifications
- Guru
- More

More drawer:
- Attendance Review
- Homework
- Classes
- Students
- Marks Entry
- Messages
- Library

Teacher mobile must optimize for immediate classroom work.

## 5.6 Parent
Bottom nav:
- Dashboard
- Attendance
- Notifications
- Guru
- More

More drawer:
- Fees
- Homework
- Exams
- Transport
- Messages
- Progress
- Library

Parent mobile must stay simple and child-focused.

## 5.7 Student
Bottom nav:
- Dashboard
- Learning
- Notifications
- Guru
- More

More drawer:
- Attendance
- Homework
- Exams
- Transport
- Library
- Messages

## 5.8 Finance Staff
Bottom nav:
- Dashboard
- Fee Collection
- Notifications
- Guru
- More

More drawer:
- Invoices
- Reconciliation
- Discounts
- Reports
- Settings

## 5.9 HR Admin
Bottom nav:
- Dashboard
- Payroll
- Notifications
- Guru
- More

More drawer:
- Staff
- Recruitment
- Leave
- Appraisals
- Tax & Proofs
- Reports
- Settings

## 5.10 Librarian
Bottom nav:
- Dashboard
- Issue / Return
- Notifications
- Guru
- More

More drawer:
- Catalog
- Reservations
- Fines
- Digital Library
- Reading Progress
- Reports
- Settings

## 5.11 Security
Bottom nav:
- Dashboard
- Check-in
- Notifications
- Guru
- More

More drawer:
- Active Visitors
- Pickup Requests
- Security Incidents
- Reports
- Settings

Security mobile must optimize for gate speed and low friction.

---

# 6. Quick Actions Bar

For selected roles, show a quick action row on Dashboard.

Examples:

## Teacher
- Take Attendance
- Homework
- Marks Entry

## Finance
- Collect Fee
- View Dues
- Generate Receipt

## Security
- Check-in Visitor
- Pickup Requests
- SOS

## Librarian
- Issue Book
- Return Book
- Search Catalog

This should appear above lower-priority dashboard widgets.

---

# 7. Mobile Settings Access

Do not expose full complex settings trees by default on mobile.

Rules:
- surface only the most commonly used settings on mobile
- keep deep configuration in a “Settings” screen with search
- very complex admin configuration may remain web-preferred

Examples of okay mobile settings:
- notification preferences
- profile
- selected fee settings for finance
- pickup rules quick toggle for security admin

Examples of web-preferred settings:
- full payroll configuration
- full report template designer
- large master data administration
- complex timetable optimization configuration

---

# 8. Search and Guru on Mobile

Search should not be the only access path, but it should be prominent.

Rules:
- Guru entry should always be available in top bar or bottom nav
- search should support modules, entities, and quick actions
- on mobile, Guru may double as assisted search

Examples:
- “Find student Aarav”
- “Show overdue fees”
- “Open pickup requests”

---

# 9. Drawer Grouping Rules

Inside the More drawer, group items clearly.

Suggested grouping:
- Work
- Records
- Reports
- Settings

Example for teacher:
- Work: Attendance Review, Homework, Marks Entry
- Records: Classes, Students
- Reports: Class summaries
- Settings: minimal or none

Example for super admin:
- Work: Students, Staff, Attendance, Exams, Fees
- Records: Library, Transport, Visitor & Security
- Reports
- Settings

---

# 10. Touch and Usability Rules

- minimum touch target size must be mobile-friendly
- primary actions should be reachable with one thumb where possible
- destructive actions require confirmation
- scanning workflows should be optimized for one-hand usage
- avoid hover-dependent interactions
- do not hide critical status by using only color; add labels/icons

---

# 11. Notification and Task Surfacing

On mobile, high-priority tasks and alerts should surface more aggressively.

Examples:
- teacher with attendance pending sees Take Attendance shortcut
- parent with fee due sees Fees shortcut and due banner
- security with pending pickups sees Pickup Requests badge
- HR with payroll pending sees Payroll badge

Badges should reflect actionable count, not vanity count.

---

# 12. Offline / Low-Connectivity Rules

Since mobile and wrappers may be used in unstable networks:

- keep latest dashboard summary cached where safe
- allow limited offline viewing for recent records where appropriate
- show sync state clearly
- queue supported actions if designed for offline mode
- ensure notifications and badges refresh safely after reconnect

This is especially important for:
- attendance
- pickup/security
- transport
- library issue/return if mobile-assisted

---

# 13. Non-Negotiable Rules

- mobile navigation must be role-aware
- bottom navigation must stay simple
- high-frequency actions must be directly accessible
- More drawer must contain secondary items
- Dashboard remains default landing page
- Teacher, Parent, Security, Finance, and Librarian mobile flows must optimize for speed
- mobile navigation must not mirror desktop one-to-one
